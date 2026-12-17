// Copies the consent + analytics script into each public site. `--check` only reports drift.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const source = readFileSync(join(root, 'scripts/analytics/consent-analytics.js'), 'utf8').replace(/\r\n/g, '\n');

// Not listed on purpose: canwemarry blocks Google by design (page addresses are sensitive).
const apps = [
  'Global-Trade-Infrastructure-main', 'Imperialpedia-nextjs-main', 'about.baalvion.com', 'ai.baalvion.com',
  'amarisemaisonavenue.com', 'baalvion.com', 'controlthemarket.com', 'baalvionstack.com',
  'community.marketunderworld.com', 'ir.baalvion.com', 'jobs.baalvion.com', 'lawelitenetwork.com',
  'marketunderworld.com', 'media.baalvion.com', 'mining.baalvion.com', 'newaiskillsteam.baalvion.com',
  'proxy.baalvionstack.com', 'research.baalvion.com', 'sales.baalvion.com', 'signal.baalvion.com',
];

// Apps that do not serve from a public folder.
const others = [
  'Frontend/Imperialpedia-main/assets/js/consent-analytics.js',
  'baal-token/website/consent-analytics.js',
];

const check = process.argv.includes('--check');
let stale = 0;
for (const target of [...apps.map((app) => `Frontend/${app}/public/consent-analytics.js`), ...others]) {
  const file = join(root, target);
  let current = null;
  try {
    current = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const same = current === source;
  if (same) continue;
  stale += 1;
  if (!check) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, source);
  }
  console.log(`${check ? 'out of date' : 'written'}: ${target}`);
}
if (check && stale) process.exit(1);
