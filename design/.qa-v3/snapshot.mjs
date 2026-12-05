/* Scope guard for the design-only pass. No Git operations. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const output = path.join(here, 'baseline.json');
function walk(dir) {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
    if (['.git', 'node_modules', 'runtime', '.qa-v3', 'v3-art'].includes(entry.name)) return [];
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(file) : entry.isFile() ? [file] : [];
  });
}
if (fs.existsSync(output)) throw new Error('Baseline already exists; do not overwrite it.');
const hashes = Object.fromEntries(walk(root).map(file => [path.relative(root, file), crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')]));
fs.writeFileSync(output, JSON.stringify(hashes, null, 2));
console.log(`Recorded ${Object.keys(hashes).length} existing files.`);
