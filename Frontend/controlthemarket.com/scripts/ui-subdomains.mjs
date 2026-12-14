// One sign-in across the portal addresses. Needs a fresh local stack started with
// CTM_LOCAL_SITE=http://ctm.localhost:3130, and the website on :3130 with
// SITE_URL=http://ctm.localhost:3130 CTM_PORTAL_SUBDOMAINS=true.
// Usage: node scripts/ui-subdomains.mjs
import { createRequire } from 'node:module';
import path from 'node:path';

const repo = path.resolve(import.meta.dirname, '../../..');
const { chromium } = createRequire(path.join(repo, 'package.json'))('@playwright/test');

const APEX = 'http://ctm.localhost:3130';
const at = (name, rest = '/') => `http://${name}.ctm.localhost:3130${rest}`;
const PASSWORD = 'Str0ng-Passw0rd!9x';
const run = Date.now();
const browser = await chromium.launch();
const problems = [];
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : ` :: ${extra}`}`); };
const open = async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`${page.url()} ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/40[0139]|429/.test(m.text())) problems.push(`${page.url()} ${m.text().slice(0, 200)}`); });
  page.setDefaultTimeout(20000);
  return { context, page };
};
// The portal is ready once the session check has finished and it has not sent the person to sign in.
const inPortal = async (page) => {
  await settle(page);
  await page.getByText('Checking your session…').waitFor({ state: 'detached' }).catch(() => {});
  await settle(page);
  return !page.url().includes('/login') && page.getByRole('button', { name: 'Sign out' }).isVisible();
};
const settle = (page) => page.waitForLoadState('networkidle');

async function register(page, who, next) {
  await page.goto(`${APEX}/register?next=${next}`);
  await settle(page);
  await page.getByLabel('Your name').fill(`Test ${who}`);
  await page.getByLabel('Email').fill(`${who}-${run}@example.com`);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByLabel(/I accept|I agree/).check().catch(() => {});
  await page.locator('form button').last().click();
}

for (const [who, next, home, other] of [['creator', '/creator', 'creators', 'brands'], ['brand', '/brand', 'brands', 'creators']]) {
  const { context, page } = await open();
  await register(page, who, next);
  await page.waitForURL((u) => u.host.startsWith(`${home}.`), { timeout: 20000 }).catch(() => {});
  check(`${who}: after registering lands on ${home}.`, page.url().startsWith(at(home)), page.url());
  check(`${who}: is signed in there, without a second sign-in`, await inPortal(page), page.url());
  const cookie = (await context.cookies()).find((c) => c.name === 'baalvion_refresh');
  check(`${who}: one sign-in cookie for the whole site`, cookie?.domain === '.ctm.localhost', JSON.stringify(cookie?.domain));
  await page.reload(); await settle(page);
  check(`${who}: still signed in after a reload`, await inPortal(page), page.url());
  await page.goto(at(other)); await settle(page);
  check(`${who}: also signed in on ${other}.`, await inPortal(page), page.url());
  await page.goto(`${APEX}/`); await settle(page);
  await page.locator('footer').getByRole('link', { name: who === 'creator' ? 'Creator portal' : 'Brand portal' }).click();
  await page.waitForURL((u) => u.host.startsWith(`${home}.`)).catch(() => {});
  check(`${who}: the footer link opens ${home}. signed in`, page.url().startsWith(at(home)) && await inPortal(page), page.url());
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL(/\/login/).catch(() => {});
  await page.goto(at(other)); await page.waitForURL(/\/login/).catch(() => {});
  check(`${who}: signing out signs out every address`, /\/login/.test(page.url()), page.url());
  // Signing in again, from the portal's own address.
  await page.goto(at(home)); await page.waitForURL(/\/login/); await settle(page);
  await page.getByLabel('Email').fill(`${who}-${run}@example.com`);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.locator('form button').last().click();
  await page.waitForURL((u) => u.host.startsWith(`${home}.`) && u.pathname === next).catch(() => {});
  check(`${who}: signs in on ${home}. and reaches the portal`, await inPortal(page), page.url());
  await context.close();
}

const { page } = await open();
await page.goto(`${APEX}/admin`); await page.waitForURL((u) => u.host.startsWith('admin.')).catch(() => {});
check('/admin moves to admin.', page.url().startsWith(at('admin')), page.url());
for (const p of ['/', '/pricing', '/for-brands', '/for-creators', '/campaigns']) { await page.goto(`${APEX}${p}`); await settle(page); }
await browser.close();
check('no browser errors', problems.length === 0, [...new Set(problems)].slice(0, 6).join(' | '));
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
