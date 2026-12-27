import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compareRuns, lapScale, seconds} from './docs/service.mjs';

const reports = JSON.parse(readFileSync(new URL('./docs/samples/service.json', import.meta.url)));

test('all backups share a lap-time ruler, with no point for a blocked restart', () => {
  const recovery = compareRuns(reports);
  const {ticks, percent} = lapScale(recovery);
  assert.deepEqual(ticks, [80,81,82,83,84]);
  assert.equal(percent(recovery.stale.before), 26.25);
  assert.equal(percent(recovery.stale.after), 85.5);
  assert.equal(percent(recovery.current.after), percent(recovery.current.before));
  assert.equal(percent(recovery.missing.after), null);
});

test('recorded HTTP results distinguish file matches from recovered progress', () => {
  const {current, stale, missing} = compareRuns(reports);
  assert.equal(current.ok, true);
  assert.equal(current.matched, stale.matched);
  assert.equal(stale.ok, false);
  assert.equal(seconds(stale.after - stale.before, 'de'), '2,370 s');
  assert.equal(seconds(current.after, 'en'), '81.050 s');
  assert.equal(missing.after, null);
  assert.equal(missing.matched, 4);
});

test('a missing, mislabeled or contradictory run cannot claim a successful restart', () => {
  for (const change of [
    r => {delete r.stale;},
    r => {r.current = r.stale;},
    r => {r.current.after.laps = 8;},
    r => {r.current.after.route = ['A/B', 'C', 'A'];},
    r => {r.stale.after.best_ms['12'] = 1;},
    r => {r.stale.ok = true;},
    r => {r.stale.after.best_ms['04'] = r.stale.before.best_ms['04'];},
    r => {r.missing.after = r.current.after;},
    r => {r.stale.before.best_ms['04'] -= 1;},
  ]) {
    const altered = structuredClone(reports);
    change(altered);
    assert.throws(() => compareRuns(altered));
  }
});
