import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { REPO_ROOT } from '../token/src/guards.ts';
import { buildCounselPack } from '../website/src/counsel-pack.ts';

// Usage:
//   node scripts/build-lawyer-pack.ts --out <dir>                     standalone HTML (inline CSS) for email/PDF
//   node scripts/build-lawyer-pack.ts --site-dir website/dist --slug <random>
//        unlisted, noindex page at <site-dir>/counsel-<slug>/ (NOT deployed by this script)
const { values } = parseArgs({
  options: { out: { type: 'string' }, 'site-dir': { type: 'string' }, slug: { type: 'string' } },
});
const stamp = new Date().toLocaleDateString('en-CA'); // local date, YYYY-MM-DD

if (values.out) {
  const dir = resolve(values.out);
  mkdirSync(dir, { recursive: true });
  const { html } = buildCounselPack(REPO_ROOT, {
    inlineCss: true,
    noindex: true,
    generatedOn: stamp,
  });
  writeFileSync(join(dir, 'BAAL-lawyer-pack.html'), html);
  console.log(`wrote ${join(dir, 'BAAL-lawyer-pack.html')}`);
}
if (values['site-dir']) {
  const slug = values.slug ?? '';
  if (!/^[a-z0-9]{16,}$/.test(slug))
    throw new Error('--slug must be at least 16 lowercase letters or digits (an unguessable path)');
  const dir = join(resolve(values['site-dir']), `counsel-${slug}`);
  mkdirSync(dir, { recursive: true });
  const { html, css } = buildCounselPack(REPO_ROOT, {
    inlineCss: false,
    noindex: true,
    generatedOn: stamp,
  });
  writeFileSync(join(dir, 'index.html'), html);
  writeFileSync(join(dir, 'counsel.css'), css);
  console.log(`wrote ${dir} (unlisted, noindex; not deployed)`);
}
if (!values.out && !values['site-dir'])
  throw new Error('give --out <dir> and/or --site-dir <dir> --slug <slug>');
