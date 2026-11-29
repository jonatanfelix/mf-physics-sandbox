// Reference/gate sanity: every script, style and imported module under game/ resolves to a local
// file, and no reachable source names a network URL. Run with: node tools/check-references.mjs
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve, relative, isAbsolute } from 'node:path';
import assert from 'node:assert/strict';

const root = resolve('game');
const html = readFileSync(resolve(root, 'index.html'), 'utf8');
const reachable = [];
const seen = new Set();

function localPath(spec, fromDir) {
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(spec)) return null;
  if (spec.startsWith('//')) return null;
  const clean = spec.split(/[?#]/)[0];
  return clean.startsWith('/') ? resolve(root, clean.slice(1)) : resolve(fromDir, clean);
}

function check(spec, fromDir, where) {
  const target = localPath(spec, fromDir);
  assert.ok(target !== null, `${where}: reference is not a local path: ${spec}`);
  const rel = relative(root, target);
  assert.ok(rel !== '' && !rel.startsWith('..') && !isAbsolute(rel), `${where}: reference leaves game/: ${spec}`);
  assert.ok(existsSync(target), `${where}: missing file ${spec}`);
}

// index.html: script src, link href, media src, importmap values.
for (const tag of html.matchAll(/<(script|link|img|source|video|audio|iframe)\b[^>]*>/gi)) {
  const attrs = tag[0];
  for (const m of attrs.matchAll(/\b(src|href)="([^"]+)"/gi)) {
    check(m[2], root, 'index.html');
  }
}
assert.ok(!/<script[^>]+type="importmap"/i.test(html), 'no import map is used');
assert.ok(!/https?:|url\(\s*["']?(?!data:)/i.test(html), 'index.html has no network/style URL');

// Walk module imports from the entry script.
const queue = [resolve(root, 'src/main.js')];
while (queue.length > 0) {
  const file = queue.pop();
  if (seen.has(file)) continue;
  seen.add(file);
  const code = readFileSync(file, 'utf8');
  assert.ok(!/https?:\/\//i.test(code), `${relative(root, file)} names a network URL`);
  for (const m of code.matchAll(/(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s*['"]([^'"]+)['"]/g)) {
    const spec = m[1] ?? m[2] ?? m[3];
    check(spec, dirname(file), relative(root, file));
    const target = localPath(spec, dirname(file));
    if (target.endsWith('.js') || target.endsWith('.mjs')) queue.push(target);
  }
}

// style.css: no remote fonts/images.
const css = readFileSync(resolve(root, 'style.css'), 'utf8');
for (const m of css.matchAll(/url\(([^)]+)\)/g)) assert.ok(m[1].trim().startsWith('data:'), `style.css loads ${m[1]}`);

console.log(`reachable modules: ${seen.size}`);
console.log([...seen].map((f) => relative(root, f)).sort().join('\n'));
console.log('reference checks passed');
