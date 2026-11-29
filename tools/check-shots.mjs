// Screenshot gate check: 3 or 4 PNG/JPEG files, 1280x720 here, each at most 256 KiB. Reads the
// dimensions straight from the file headers. Run with: node tools/check-shots.mjs
import { readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const MAX_BYTES = 262144;
const names = readdirSync('screenshots').filter((n) => !n.startsWith('.')).sort();
assert.ok(names.length >= 3 && names.length <= 4, `need 3 or 4 screenshots, have ${names.length}`);

for (const name of names) {
  const bytes = readFileSync(`screenshots/${name}`);
  assert.ok(bytes.length <= MAX_BYTES, `${name} is over 256 KiB`);
  let width;
  let height;
  if (bytes[0] === 0x89 && bytes[1] === 0x50) {
    width = bytes.readUInt32BE(16);
    height = bytes.readUInt32BE(20);
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset < bytes.length) {
      if (bytes[offset] !== 0xff) { offset += 1; continue; }
      const marker = bytes[offset + 1];
      const length = bytes.readUInt16BE(offset + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        height = bytes.readUInt16BE(offset + 5);
        width = bytes.readUInt16BE(offset + 7);
        break;
      }
      offset += 2 + length;
    }
  }
  assert.ok(width !== undefined, `${name} is neither a whole PNG nor a JPEG`);
  assert.ok(Math.max(width, height) <= 1280, `${name} long side is ${Math.max(width, height)}`);
  assert.ok(Math.min(width, height) >= 480, `${name} short side is ${Math.min(width, height)}`);
  console.log(`${name}: ${width}x${height}, ${bytes.length} bytes`);
}
console.log(`screenshot checks passed (${names[0]} is the cover)`);
