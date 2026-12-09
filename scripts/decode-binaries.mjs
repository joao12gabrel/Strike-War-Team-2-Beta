// Binaries are stored in git as <file>.b64 (base64 text) because the upload
// channel only accepts UTF-8. This restores the original files before build.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const skip = new Set(['node_modules', 'dist', 'dist-server', '.git']);
let count = 0;
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (name.endsWith('.b64')) {
      writeFileSync(p.slice(0, -4), Buffer.from(readFileSync(p, 'utf8'), 'base64'));
      count++;
    }
  }
}
walk(process.cwd());
console.log(`decode-binaries: restored ${count} files`);
