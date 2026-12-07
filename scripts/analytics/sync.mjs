// Copies the consent + analytics script into each public site. `--check` only reports drift.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const source = readFileSync(join(root, 'scripts/analytics/consent-analytics.js'), 'utf8').replace(/\r\n/g, '\n');

const apps = [
  'Global-Trade-Infrastructure-main', 'Imperialpedia-nextjs-main', 'about.baalvion.com', 'ai.baalvion.com',
  'amarisemaisonavenue.com', 'baalvion.com', 'baalvionstack.com', 'canwemarry.baalvion.com',
  'community.marketunderworld.com', 'ir.baalvion.com', 'jobs.baalvion.com', 'lawelitenetwork.com',
  'marketunderworld.com', 'media.baalvion.com', 'mining.baalvion.com', 'newaiskillsteam.baalvion.com',
  'proxy.baalvionstack.com', 'research.baalvion.com', 'sales.baalvion.com', 'signal.baalvion.com',
];

// Apps that do not serve from a public folder.
const others = ['Frontend/Imperialpedia-main/assets/js/consent-analytics.js'];

const check = process.argv.includes('--check');
let stale = 0;
for (const target of [...apps.map((app) => `Frontend/${app}/public/consent-analytics.js`), ...others]) {
  const file = join(root, target);
  const same = existsSync(file) && readFileSync(file, 'utf8').replace(/\r\n/g, '\n') === source;
  if (same) continue;
  stale += 1;
  if (!check) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, source);
  }
  console.log(`${check ? 'out of date' : 'written'}: ${target}`);
}
if (check && stale) process.exit(1);
