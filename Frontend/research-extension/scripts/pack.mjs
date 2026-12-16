// Builds dist-store/: only the files the Chrome Web Store needs (manifest, src, icons), pointed at the real site, and checks the manifest.
//   node scripts/pack.mjs      then zip the CONTENTS of dist-store/ and upload it in the Chrome Web Store developer dashboard.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist-store');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const item of ['src', 'icons', 'manifest.json']) fs.cpSync(path.join(root, item), path.join(out, item), { recursive: true });

const manifest = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8'));
const config = fs.readFileSync(path.join(out, 'src', 'config.js'), 'utf8');
const problems = [];
if (!/https:\/\/research\.baalvion\.com/.test(config)) problems.push('config.js does not point at https://research.baalvion.com');
if (/localhost|127\.0\.0\.1/.test(JSON.stringify(manifest)) || /localhost|127\.0\.0\.1/.test(config)) problems.push('a local address is in the build');
if (manifest.manifest_version !== 3) problems.push('not a Manifest V3 extension');
if ((manifest.permissions || []).some((p) => !['storage'].includes(p))) problems.push(`unexpected permissions: ${manifest.permissions}`);
if (String(manifest.description || '').length > 132) problems.push(`description is ${manifest.description.length} characters; the store allows 132`);
if (String(manifest.name || '').length > 75) problems.push('name is longer than the 75 characters the store allows');
for (const f of ['16', '48', '128']) if (!fs.existsSync(path.join(out, 'icons', `${f}.png`))) problems.push(`icon ${f}.png missing`);
if (problems.length) { console.error(`NOT READY:\n- ${problems.join('\n- ')}`); process.exit(1); }
console.log(`dist-store ready: version ${manifest.version}, permissions ${JSON.stringify(manifest.permissions)}, hosts ${JSON.stringify(manifest.host_permissions)}`);
