// Only the tiny, stored ZIP layout from fixtures.py is supported. Never writes
// files or accepts uploads. The Python CLI handles real sandboxed restore drills.
const namePattern = /^[a-z]+\/[a-z]+\.[a-z]+$/;

function requireSample(ok) {
  if (!ok) throw new Error('Unsupported or damaged sample ZIP');
}

function readSample(bytes) {
  requireSample(bytes instanceof Uint8Array && bytes.length >= 22 && bytes.length <= 65536);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = at => view.getUint16(at, true);
  const u32 = at => view.getUint32(at, true);

  // End of central directory. One disk, no comment, no ZIP64.
  const end = bytes.length - 22;
  const count = u16(end + 10);
  const directory = u32(end + 16);
  requireSample(u32(end) === 0x06054b50 && u32(end + 4) === 0 && u16(end + 20) === 0);
  requireSample(count > 0 && count <= 32 && u16(end + 8) === count);
  requireSample(directory + u32(end + 12) === end);

  const files = new Map();
  let local = 0;
  let entry = directory;
  for (let i = 0; i < count; i++) {
    // Both headers must describe the same contiguous, uncompressed regular file.
    requireSample(entry + 46 <= end && local + 30 <= directory);
    requireSample(u32(entry) === 0x02014b50 && u32(local) === 0x04034b50);
    requireSample(u32(entry + 42) === local && u32(entry + 38) === 0x81a40000);
    requireSample(u32(entry + 8) === 0 && u32(entry + 30) === 0 && u16(entry + 34) === 0);
    const length = u16(entry + 28);
    const size = u32(entry + 24);
    const start = local + 30 + length;
    requireSample(u32(entry + 20) === size && start + size <= directory);
    requireSample(entry + 46 + length <= end && length > 0 && length <= 80);

    // Version, flags, method, timestamp, CRC, sizes and name/extra lengths.
    for (let j = 0; j < 26; j++) {
      requireSample(bytes[local + 4 + j] === bytes[entry + 6 + j]);
    }
    const name = bytes.subarray(local + 30, start);
    requireSample(name.every((byte, j) => byte === bytes[entry + 46 + j]));
    const path = String.fromCharCode(...name);
    requireSample(namePattern.test(path) && !files.has(path));
    files.set(path, bytes.subarray(start, start + size));
    local = start + size;
    entry += 46 + length;
  }
  requireSample(local === directory && entry === end);
  return files;
}

// Read the track from the bundled ZIP only. A missing road file means no edges.
export function trackPlan(zipBytes) {
  const files = readSample(zipBytes);
  const text = path => new TextDecoder('utf-8', { fatal: true }).decode(files.get(path));
  const race = /^\[race\]\ntrack=quarry\nlaps=([38])\nweather=dry\n$/.exec(text('config/server.ini'));
  requireSample(race);
  const positions = text('world/checkpoints.csv').trimEnd().split('\n');
  requireSample(positions.shift() === 'id,x_m,y_m' && positions.length === 3);
  const points = positions.map((line, i) => {
    const match = /^([ABC]),(\d{1,3}),(\d{1,3})$/.exec(line);
    requireSample(match && match[1] === 'ABC'[i]);
    return { id: match[1], x: Number(match[2]), y: Number(match[3]) };
  });
  const roads = [];
  if (files.has('world/roads.csv')) {
    const links = text('world/roads.csv').trimEnd().split('\n');
    requireSample(links.shift() === 'from,to,surface' && links.length === 3);
    for (const [i, line] of links.entries()) {
      const match = /^([ABC]),([ABC]),(asphalt|gravel)$/.exec(line);
      requireSample(match && match[1] === 'ABC'[i] && match[2] === 'BCA'[i]);
      roads.push({ from: match[1], to: match[2], surface: match[3] });
    }
  }
  return { laps: Number(race[1]), points, roads };
}

async function sha256(data) {
  const hash = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function inspect(zipBytes, manifest) {
  if (manifest?.version !== 1 || !manifest.files || typeof manifest.files !== 'object'
      || Array.isArray(manifest.files)) throw new Error('Invalid sample manifest');
  const trusted = new Map(Object.entries(manifest.files));
  if (!trusted.size || trusted.size > 32) throw new Error('Invalid file count');
  for (const [path, hash] of trusted) {
    if (!namePattern.test(path) || typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash)) {
      throw new Error('Invalid file entry');
    }
  }
  const files = readSample(zipBytes);
  const paths = new Set([...trusted.keys(), ...files.keys()]);
  return Promise.all([...paths].sort().map(async path => {
    const data = files.get(path);
    const expected = trusted.get(path) ?? null;
    const actual = data ? await sha256(data) : null;
    const status = !data ? 'missing' : !expected ? 'extra' : actual === expected ? 'ok' : 'changed';
    return { path, status, expected, actual, size: data?.length ?? null };
  }));
}
