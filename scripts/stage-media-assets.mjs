import { cpSync, existsSync, lstatSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Copies the pinned media runtime staged by prepare-media-assets.mjs into the
// exported site, so /__shipsite/media/* is served from the site's own origin
// in every environment while the source tree stays under its size limit.
const root = process.cwd();
const stage = join(root, '.cache', 'shipsite-media', 'stage', '__shipsite', 'media');
const target = join(root, 'dist', '__shipsite', 'media');
if (!existsSync(stage)) throw new Error('Media runtime not staged: run the prebuild first');
const count = (dir) => readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(join(dir, e.name)) : 1), 0);
const files = count(stage);
cpSync(stage, target, { recursive: true, verbatimSymlinks: false });
const staged = count(target);
if (staged !== files) throw new Error(`Media staging mismatch: ${files} staged, ${staged} copied`);
let bytes = 0;
const measure = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, e.name); if (e.isDirectory()) measure(p); else bytes += statSync(p).size; } };
measure(target);
if (bytes > 25 * 1024 * 1024 * 12) throw new Error('Staged media exceeds deployment budget');
console.log(`Media runtime staged into dist/__shipsite/media: ${files} files`);
