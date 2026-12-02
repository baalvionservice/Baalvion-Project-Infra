// Builds dist-dev/: the same extension pointed at the local site (http://localhost:3045), for trying it before it is published.
//   node scripts/make-dev.mjs [site address]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist-dev');
const site = (process.argv[2] || 'http://localhost:3045').replace(/\/$/, '');
const url = new URL(site);

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const item of ['src', 'icons']) fs.cpSync(path.join(root, item), path.join(out, item), { recursive: true });

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
manifest.name += ' (local test)';
manifest.host_permissions = [`${url.origin}/*`];
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
fs.writeFileSync(path.join(out, 'src', 'config.js'), `var BAALVION_CONFIG = { apiBase: ${JSON.stringify(url.origin)}, siteBase: ${JSON.stringify(url.origin)} };\n`);
console.log(`dist-dev ready, pointed at ${url.origin}`);
