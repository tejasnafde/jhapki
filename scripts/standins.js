// Finds silent stand-ins among the recordings. It looks at the sound itself, so no list can be out of date:
// silence packs down to almost nothing, a real recording hardly at all.
// app.config.js uses it for every build. By hand, it fails if it finds one: node scripts/standins.js assets/sounds
const { readFileSync, readdirSync } = require('node:fs');
const { join, parse } = require('node:path');
const { gzipSync } = require('node:zlib');

const isSilent = (data) => gzipSync(data).length < Math.max(1000, data.length / 2);
const recordings = (dir) => readdirSync(dir).filter((f) => !f.startsWith('.')).sort();
const standins = (dir) => recordings(dir).filter((f) => isSilent(readFileSync(join(dir, f)))).map((f) => parse(f).name);

module.exports = { standins };

if (require.main === module) {
  const dir = process.argv[2], all = recordings(dir), silent = standins(dir);
  console.log(`${all.length} recordings, ${silent.length} silent${silent.length ? `: ${silent.join(', ')}` : ''}`);
  process.exitCode = all.length && !silent.length ? 0 : 1;
}
