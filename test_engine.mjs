import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inspect, trackPlan } from './docs/engine.mjs';
import { drawTrack } from './docs/track.mjs';

const sample = name => readFileSync(new URL('./docs/samples/' + name, import.meta.url));
const manifest = JSON.parse(sample('manifest.json'));
const clean = sample('clean.zip');
const changed = sample('changed.zip');
const missing = sample('missing.zip');

test('track plan reads lap count, coordinates and surfaces from each archive', () => {
  const plan = trackPlan(clean);
  assert.deepEqual(plan.points, [{id:'A', x:0, y:0}, {id:'B', x:200, y:40}, {id:'C', x:80, y:240}]);
  assert.deepEqual(plan.roads, [
    {from:'A', to:'B', surface:'asphalt'}, {from:'B', to:'C', surface:'gravel'},
    {from:'C', to:'A', surface:'asphalt'},
  ]);
  assert.equal(plan.laps, 3);
  assert.deepEqual(trackPlan(missing), {...plan, roads: []});
  assert.deepEqual(trackPlan(changed), {...plan, laps: 8});
  const moved = Buffer.from(clean);
  moved.write('210', clean.indexOf('200,40'));
  assert.equal(trackPlan(moved).points[1].x, 210);
});

test('unexpected lap settings and disconnected routes do not get a scripted diagram', () => {
  for (const [original, replacement] of [['laps=3', 'laps=4'], ['B,C,gravel', 'A,C,gravel']]) {
    const bytes = Buffer.from(clean);
    bytes.write(replacement, clean.indexOf(original));
    assert.throws(() => trackPlan(bytes), /sample ZIP/);
  }
});

test('the track map marks missing connections separately from asphalt and gravel', () => {
  const original = trackPlan(clean);
  const missingMap = drawTrack(trackPlan(missing), original);
  assert.equal(missingMap.match(/class="gap"/g)?.length, 3);
  assert.doesNotMatch(missingMap, /class="road"|NaN|Infinity/);
  const intact = drawTrack(trackPlan(changed), original);
  assert.equal(intact.match(/class="asphalt"/g)?.length, 2);
  assert.equal(intact.match(/class="gravel"/g)?.length, 1);
  assert.doesNotMatch(intact, /class="gap"|NaN|Infinity/);
});

test('all five clean files match their external hashes', async () => {
  const rows = await inspect(clean, manifest);
  assert.equal(rows.length, 5);
  assert.deepEqual(rows.map(row => row.path), Object.keys(manifest.files).sort());
  for (const row of rows) {
    assert.equal(row.status, 'ok');
    assert.equal(row.actual, manifest.files[row.path]);
    assert.ok(row.size > 0);
  }
});

test('missing road data is identified by name, never treated as an empty file', async () => {
  const rows = await inspect(missing, manifest);
  assert.equal(rows.filter(row => row.status === 'ok').length, 4);
  assert.deepEqual(rows.filter(row => row.status !== 'ok'), [{
    path: 'world/roads.csv', status: 'missing', expected: manifest.files['world/roads.csv'],
    actual: null, size: null,
  }]);
});

test('changing only the lap count preserves file and ZIP sizes but changes the digest', async () => {
  assert.equal(changed.length, clean.length);
  assert.ok(clean.includes('laps=3') && changed.includes('laps=8'));
  const [original] = await inspect(clean, manifest);
  const [config, ...rest] = await inspect(changed, manifest);
  assert.equal(config.path, 'config/server.ini');
  assert.equal(config.size, original.size);
  assert.equal(config.status, 'changed');
  assert.notEqual(config.actual, original.actual);
  assert.deepEqual(rest.map(row => row.status), ['ok', 'ok', 'ok', 'ok']);
});

test('a file absent from the trusted list is extra', async () => {
  const reduced = structuredClone(manifest);
  delete reduced.files['config/server.ini'];
  const [config] = await inspect(clean, reduced);
  assert.equal(config.status, 'extra');
  assert.equal(config.expected, null);
  assert.equal(config.actual, manifest.files[config.path]);
});

test('unsupported headers and truncated samples cannot produce a pass', async () => {
  const directory = clean.readUInt32LE(clean.length - 6);
  const compressed = Buffer.from(clean);
  compressed.writeUInt16LE(8, 8);
  compressed.writeUInt16LE(8, directory + 10);
  const mismatch = Buffer.from(clean);
  mismatch[30] ^= 1;
  for (const bytes of [clean.subarray(0, -1), clean.subarray(0, 10), compressed, mismatch]) {
    await assert.rejects(inspect(bytes, manifest), /sample ZIP/);
  }
});

test('invalid manifests cannot produce a pass', async () => {
  for (const invalid of [null, {}, { ...manifest, version: 2 },
    { version: 1, files: {} }, { version: 1, files: { 'config/server.ini': 'invalid' } }]) {
    await assert.rejects(inspect(clean, invalid), /Invalid/);
  }
});
