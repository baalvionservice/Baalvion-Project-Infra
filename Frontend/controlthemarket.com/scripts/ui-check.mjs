// Clicks through the running local site in a real browser. Usage: node scripts/ui-check.mjs <screenshot folder>
// Needs the local stack and the website on :3130.
import { createRequire } from 'node:module';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const require = createRequire(path.resolve(import.meta.dirname, '../../../package.json'));
const { chromium } = require('@playwright/test');

const BASE = 'http://localhost:3130';
const shots = process.argv[2] || '.';
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : ` :: ${extra}`}`); };

for (let i = 0; i < 60; i += 1) {
  if (await fetch(BASE).then((r) => r.ok, () => false)) break;
  await new Promise((r) => setTimeout(r, 500));
}

const browser = await chromium.launch();
const problems = [];
const watch = (page) => {
  page.on('pageerror', (e) => problems.push(`${page.url()} ${e.message}`));
  // A signed-out visitor to a portal gets one expected 401 when the session is checked.
  page.on('console', (m) => { if (m.type() === 'error' && !/401|429/.test(m.text())) problems.push(`${page.url()} ${m.text()}`); });
};

// Public pages
const desktop = await browser.newPage({ viewport: { width: 1280, height: 900 } });
watch(desktop);
const paths = ['/', '/for-brands', '/for-creators', '/how-it-works', '/campaigns', '/pricing', '/about', '/contact', '/faq',
  ...['creator-terms', 'brand-terms', 'reward-policy', 'content-policy', 'disputes-and-refunds', 'privacy', 'cookies'].map((s) => `/policies/${s}`)];
const titles = new Set();
for (const p of paths) {
  const res = await desktop.goto(BASE + p);
  const info = await desktop.evaluate(() => ({
    h1: document.querySelectorAll('h1').length, title: document.title,
    description: document.querySelector('meta[name="description"]')?.content,
    canonical: document.querySelector('link[rel="canonical"]')?.href,
    links: [...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute('href')),
  }));
  titles.add(info.title);
  check(`${p}: 200, one H1, description, canonical`, res.status() === 200 && info.h1 === 1 && info.description && info.canonical && new URL(info.canonical).pathname === p, JSON.stringify({ ...info, links: undefined, status: res.status() }));
  for (const href of new Set(info.links)) {
    const status = (await desktop.request.get(BASE + href)).status();
    if (status !== 200) check(`link ${href} from ${p}`, false, status);
  }
}
check('every page has its own title', titles.size === paths.length, `${titles.size} of ${paths.length}`);
const missing = await desktop.goto(`${BASE}/no-such-page`);
check('custom 404 page', missing.status() === 404 && (await desktop.textContent('h1')) === 'Page not found');
problems.length = 0;
for (const p of ['/robots.txt', '/sitemap.xml', '/opengraph-image', '/icon.svg']) check(p, (await desktop.request.get(BASE + p)).status() === 200);
const headers = (await desktop.request.get(BASE)).headers();
check('security headers', ['content-security-policy', 'strict-transport-security', 'x-content-type-options', 'x-frame-options'].every((h) => headers[h]));
const portalHost = await desktop.request.get(BASE, { headers: { host: 'admin.controlthemarket.com' } });
check('admin address shows the admin portal, hidden from search', portalHost.headers()['x-robots-tag']?.includes('noindex') || (await portalHost.text()).includes('Administration'));
await desktop.goto(BASE);
await desktop.screenshot({ path: path.join(shots, 'home-desktop.png'), fullPage: true });

// A menu entry may carry a number, so match its name up to the comma. On a phone the menu is opened first.
const menu = (page, name) => ({
  click: async () => {
    const burger = page.getByRole('button', { name: 'Menu', exact: true });
    if (await burger.isVisible() && (await burger.getAttribute('aria-expanded')) !== 'true') await burger.click();
    await page.locator('.side').getByRole('button', { name: new RegExp(`^${name}(,|$)`) }).click();
  },
});

// A new creator signs up and fills in the portal
const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
watch(phone);
await phone.goto(`${BASE}/register?next=/creator`);
const email = `ui${Date.now()}@example.com`;
await phone.getByLabel('Your name').fill('Browser Creator');
await phone.getByLabel('Email').fill(email);
await phone.getByLabel('Password').fill('Str0ng-Passw0rd!9x');
await phone.getByRole('button', { name: 'Create account' }).click();
await phone.waitForURL('**/creator', { timeout: 15000 });
check('sign up lands in the creator portal', true);
await phone.getByLabel('Creator name').fill('Browser Creator');
await phone.getByLabel('Handle (shown to brands)').fill(`ui_${Date.now() % 1e8}`);
await phone.getByLabel('Contact email').fill(email);
await phone.getByLabel('Main content language').selectOption('English');
await phone.getByLabel('I am 18 or older.').check();
await phone.getByLabel(/I accept the creator terms/).check();
await phone.getByRole('button', { name: 'Save profile' }).click();
await phone.getByRole('heading', { name: 'Needs your action' }).waitFor({ timeout: 10000 });
check('profile saves and the home screen opens', true);
await phone.screenshot({ path: path.join(shots, 'creator-home-phone.png'), fullPage: true });
await phone.reload();
await phone.getByRole('heading', { name: 'Needs your action' }).waitFor({ timeout: 10000 });
check('session survives a reload', true);
for (const tab of ['Social accounts', 'Campaigns', 'My videos', 'My posts', 'Earnings', 'Payout details', 'Profile', 'Help', 'Home']) {
  await menu(phone, tab).click();
  await phone.waitForTimeout(600);
  check(`creator screen ${tab} loads without an error`, (await phone.locator('.note.bad').count()) === 0, await phone.locator('.note.bad').allTextContents());
}
const wide = await phone.evaluate(() => document.documentElement.scrollWidth);
check('no sideways scrolling on a phone', wide <= 390, wide);
await phone.screenshot({ path: path.join(shots, 'creator-phone.png'), fullPage: true });
await phone.getByRole('button', { name: 'Menu', exact: true }).click();
await phone.getByRole('button', { name: 'Sign out' }).click();
await phone.waitForURL('**/login?next=/*');
await phone.goto(`${BASE}/creator`);
await phone.waitForURL('**/login?next=/creator', { timeout: 10000 });
check('signed out people are sent to sign in', true);

// Brand and staff portals, using the accounts the journey test created
for (const [who, path, tabs] of [
  ['brand', '/brand', ['Home', 'Promote a video', 'Campaigns', 'New campaign', 'Credits', 'Invoices', 'Company', 'Team']],
  ['boss', '/admin', ['Home', 'Campaigns', 'Review queue', 'People', 'Enquiries', 'Payments', 'Plans and credits', 'Staff and activity', 'Security']],
]) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  watch(page);
  await page.goto(`${BASE}/login?next=${path}`);
  await page.getByLabel('Email').fill(`${who}@example.com`);
  await page.getByLabel('Password').fill('Str0ng-Passw0rd!9x');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(`**${path}`, { timeout: 15000 });
  for (const tab of tabs) {
    await menu(page, tab).click();
    await page.waitForTimeout(900);
    check(`${path} tab ${tab} loads without an error`, (await page.locator('.note.bad').count()) === 0, await page.locator('.note.bad').allTextContents());
    await page.screenshot({ path: `${shots}/${path.slice(1)}-${tab.split(' ')[0].toLowerCase()}.png`, fullPage: true });
  }
  if (path === '/brand') {
    await menu(page, 'Campaigns').click();
    await page.getByRole('row').getByRole('button', { name: 'Open' }).first().click();
    await page.getByText('Reward pool used').waitFor();
  } else await menu(page, 'Home').click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${shots}/${who}-portal.png`, fullPage: true });
  await context.close();
}

// Video versions, clicked through: staff add a plan and credits, the brand uploads and watches a version
const sample = path.join(shots, 'sample.mp4');
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30', '-t', '5', '-pix_fmt', 'yuv420p', sample]);
const signIn = async (who, to) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  watch(page);
  await page.goto(`${BASE}/login?next=${to}`);
  await page.getByLabel('Email').fill(`${who}@example.com`);
  await page.getByLabel('Password').fill('Str0ng-Passw0rd!9x');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(`**${to}`, { timeout: 15000 });
  return page;
};
const staffPage = await signIn('boss', '/admin');
await menu(staffPage, 'Plans and credits').click();
await staffPage.getByLabel('Plan name').fill('Browser plan');
await staffPage.getByLabel('Price', { exact: true }).fill('49');
await staffPage.getByLabel('Credits', { exact: true }).fill('10');
await staffPage.getByRole('button', { name: 'Add plan' }).click();
await staffPage.getByText('Plan added.').waitFor();
await staffPage.getByLabel('Company').selectOption({ label: 'Testbrand' });
await staffPage.getByLabel(/a minus number/).fill('5');
await staffPage.getByLabel('Reason').fill('Browser test');
await staffPage.getByLabel('Payment reference').fill(`UI-${Date.now()}`);
await staffPage.getByRole('button', { name: 'Add credits' }).click();
await staffPage.getByText('Recorded.').waitFor();
check('staff add a plan and credits', true);
await desktop.goto(`${BASE}/pricing`);
await desktop.waitForTimeout(500);

const brandPage = await signIn('brand', '/brand');
await menu(brandPage, 'New campaign').click();
await brandPage.getByLabel('Campaign title').fill('Browser campaign');
await brandPage.getByLabel('Goal').fill('Try the video versions');
await brandPage.getByLabel(/^Brief/).fill('A campaign made by the browser check for testing.');
await brandPage.getByLabel('YouTube').check();
const inDays = (d) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
await brandPage.getByLabel('Start date').fill(inDays(1));
await brandPage.getByLabel('End date').fill(inDays(20));
await brandPage.getByLabel(/Budget you have in mind/).fill('50000');
await brandPage.getByRole('button', { name: 'Save draft' }).click();
await brandPage.getByText('Saved as a draft.').waitFor();
await menu(brandPage, 'Campaigns').click();
await brandPage.getByRole('row', { name: /Browser campaign/ }).getByRole('button', { name: 'Open' }).click();
await brandPage.getByLabel(/Upload your video/).setInputFiles(sample);
await brandPage.getByLabel(/I own this video/).check();
await brandPage.getByRole('button', { name: 'Upload', exact: true }).click();
await brandPage.getByText('Uploaded.').waitFor({ timeout: 30000 });
await brandPage.getByLabel(/Opening lines/).fill('Meet the new one\nनया जूता आज ही');
await brandPage.getByRole('button', { name: 'Make versions' }).click();
const versionWatch = brandPage.getByRole('row').getByRole('button', { name: 'Watch' });
await versionWatch.nth(1).waitFor({ timeout: 120000 });
check('brand uploads a video and gets two versions', true);
await versionWatch.first().click();
const player = brandPage.locator('table video').first();
await player.waitFor();
await brandPage.waitForTimeout(1500);
check('the version plays in the browser', (await player.evaluate((v) => v.videoWidth)) === 1080);
await player.evaluate((v) => { v.currentTime = 1; });
await brandPage.getByRole('button', { name: /Approve all 2/ }).click();
await brandPage.getByRole('button', { name: /Approve all/ }).waitFor({ state: 'detached' });
check('brand approves the versions', true);
await brandPage.screenshot({ path: path.join(shots, 'brand-versions.png'), fullPage: true });

// A person who is not a company sends a video, and staff handle it in the admin panel
const personContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
const person = await personContext.newPage();
watch(person);
await person.goto(`${BASE}/register?next=/brand`);
await person.getByLabel('Your name').fill('Riya Sharma');
await person.getByLabel('Email').fill(`riya${Date.now()}@example.com`);
await person.getByLabel('Password').fill('Str0ng-Passw0rd!9x');
await person.getByRole('button', { name: 'Create account' }).click();
await person.waitForURL('**/brand', { timeout: 15000 });
await person.getByLabel(/^Your video/).setInputFiles(sample);
await person.getByLabel(/I own this video/).check();
await person.getByLabel('Your name or brand name').fill('Riya Sharma');
await person.getByLabel('Email').fill('riya@example.com');
await person.getByLabel('Name of your video').fill('Riya dance video');
await person.getByLabel(/What is it about/).fill('A short dance video I want more people to see.');
await person.getByLabel(/Your budget/).fill('10000');
await person.screenshot({ path: path.join(shots, 'promote-phone.png'), fullPage: true });
await person.getByRole('button', { name: 'Send my video' }).click();
await person.getByText(/^Sent\. Our team/).waitFor({ timeout: 30000 });
check('a person sends a video for promotion', true);
check('the send form fits a phone', (await person.evaluate(() => document.documentElement.scrollWidth)) <= 390);

await staffPage.reload();
await menu(staffPage, 'Campaigns').click();
await staffPage.getByRole('row', { name: /Riya dance video/ }).getByRole('button', { name: 'Open' }).click();
await staffPage.getByText(/ownership confirmed/).waitFor();
await staffPage.getByRole('button', { name: 'Watch' }).first().click();
const submitted = staffPage.locator('video').first();
await submitted.waitFor();
await staffPage.waitForTimeout(1500);
check('staff watch the submitted video', (await submitted.evaluate((v) => v.videoWidth)) === 1280);
await staffPage.getByLabel(/Opening lines/).fill('Watch this move\nये डांस देखो');
await staffPage.getByRole('button', { name: 'Make versions' }).click();
await staffPage.getByRole('button', { name: /Approve all 2/ }).click({ timeout: 120000 });
await staffPage.getByRole('button', { name: /Approve all/ }).waitFor({ state: 'detached' });
check('staff make and approve versions', true);
await staffPage.getByText(/accounts gave permission/).waitFor();
check('publish box shows who is waiting', true);
await staffPage.screenshot({ path: path.join(shots, 'admin-submission.png'), fullPage: true });
await menu(staffPage, 'Home').click();
await staffPage.getByText('Checked views', { exact: true }).waitFor();
await staffPage.getByRole('heading', { name: 'Needs your action' }).waitFor();
await staffPage.waitForTimeout(800);
await staffPage.screenshot({ path: path.join(shots, 'admin-overview.png') });
check('admin overview shows view totals', (await staffPage.locator('.note.bad').count()) === 0);

// Team: the owner invites someone, who opens the link signed out, signs up and joins
const ownerPage = await signIn('brand', '/brand');
const mate = `mate${Date.now()}@example.com`;
await menu(ownerPage, 'Team').click();
await ownerPage.getByLabel('Their email').fill(mate);
await ownerPage.getByRole('button', { name: 'Invite', exact: true }).click();
const invite = await ownerPage.locator('code').textContent({ timeout: 10000 });
check('owner gets an invitation link', invite.includes('/brand?invite='), invite);
const mateContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
const matePage = await mateContext.newPage();
watch(matePage);
await matePage.goto(BASE + new URL(invite).pathname + new URL(invite).search);
await matePage.waitForURL('**/login?next=/brand', { timeout: 10000 });
await matePage.getByRole('link', { name: 'Create an account' }).click();
await matePage.waitForURL('**/register?next=/brand');
await matePage.getByLabel('Your name').fill('Team Mate');
await matePage.getByLabel('Email').fill(mate);
await matePage.getByLabel('Password').fill('Str0ng-Passw0rd!9x');
await matePage.getByRole('button', { name: 'Create account' }).click();
await matePage.waitForURL('**/brand', { timeout: 15000 });
await matePage.getByRole('button', { name: 'Join the team' }).click();
await matePage.getByText(/^You joined/).waitFor({ timeout: 10000 });
check('invited person signs up and joins', true);
await matePage.reload();
await menu(matePage, 'Team').click();
await matePage.waitForTimeout(800);
check('a member gets no invoices tab and no invite form', (await matePage.locator('.side').getByRole('button', { name: 'Invoices' }).count()) === 0 && (await matePage.getByLabel('Their email').count()) === 0);
check('team screen fits a phone', (await matePage.evaluate(() => document.documentElement.scrollWidth)) <= 390);
await matePage.screenshot({ path: path.join(shots, 'team-member-phone.png'), fullPage: true });

// Invoices: present when the company and GST details are set
await menu(ownerPage, 'Invoices').click();
const view = ownerPage.getByRole('button', { name: 'View' }).first();
if (await view.waitFor({ timeout: 8000 }).then(() => true, () => false)) {
  await view.click();
  await ownerPage.getByRole('heading', { name: /^(Tax invoice|Credit note) CT/ }).waitFor();
  await ownerPage.screenshot({ path: path.join(shots, 'invoice.png'), fullPage: true });
  await ownerPage.emulateMedia({ media: 'print' });
  const hidden = await ownerPage.evaluate(() => [getComputedStyle(document.querySelector('header')).visibility, getComputedStyle(document.querySelector('.invoice h2')).visibility]);
  check('printing shows only the invoice', hidden.join() === 'hidden,visible', hidden);
  await ownerPage.emulateMedia({ media: 'screen' });
} else console.log('skip invoices: none, so GST details are not set');

// New admin screens
await menu(staffPage, 'Home').click();
await staffPage.getByRole('heading', { name: 'Switched on' }).waitFor({ timeout: 10000 });
check('admin sees what is switched on', true);
await staffPage.screenshot({ path: path.join(shots, 'admin-switches.png'), fullPage: true });
await menu(staffPage, 'Review queue').click();
await staffPage.locator('.segments').getByRole('button', { name: /^Unusual views/ }).click();
await staffPage.getByRole('heading', { name: 'Unusual views' }).waitFor();
await menu(staffPage, 'Payments').click();
await staffPage.locator('.segments').getByRole('button', { name: 'Invoices' }).click();
await staffPage.getByRole('heading', { name: 'Tax invoices and credit notes' }).waitFor();
await staffPage.waitForTimeout(800);
check('admin reviews and finance screens load', (await staffPage.locator('.note.bad').count()) === 0, await staffPage.locator('.note.bad').allTextContents());
await staffPage.screenshot({ path: path.join(shots, 'admin-finance.png'), fullPage: true });

// Suggested lines, only when the AI key is set
await menu(staffPage, 'Campaigns').click();
await staffPage.getByRole('row', { name: /Riya dance video/ }).getByRole('button', { name: 'Open' }).click();
const suggest = staffPage.getByRole('button', { name: 'Suggest lines' });
if (await suggest.waitFor({ timeout: 8000 }).then(() => true, () => false)) {
  await suggest.click();
  await staffPage.getByText(/^Suggested by AI/).waitFor({ timeout: 15000 });
  check('suggested lines are written into the box', (await staffPage.getByLabel(/Opening lines/).inputValue()).length > 3);
} else console.log('skip suggested lines: the AI key is not set');

// The panel on a phone: the menu opens, and nothing scrolls sideways
await staffPage.setViewportSize({ width: 390, height: 844 });
await staffPage.getByRole('button', { name: 'Menu' }).click();
await menu(staffPage, 'Home').click();
await staffPage.getByRole('heading', { name: 'Needs your action' }).waitFor();
await staffPage.waitForTimeout(800);
const panelWidth = await staffPage.evaluate(() => document.documentElement.scrollWidth);
check('admin panel fits a phone', panelWidth <= 390, panelWidth);
await staffPage.screenshot({ path: path.join(shots, 'admin-phone.png') });
await staffPage.getByRole('button', { name: 'Menu' }).click();
await staffPage.screenshot({ path: path.join(shots, 'admin-phone-menu.png') });

// Contact form
await desktop.goto(`${BASE}/contact`);
await desktop.getByLabel('Your name').fill('Contact Tester');
await desktop.getByLabel('Email').fill('tester@example.com');
await desktop.getByLabel('Message').fill('A test message from the browser check.');
await desktop.getByRole('button', { name: 'Send message' }).click();
const sent = await desktop.getByRole('status').textContent({ timeout: 10000 });
check('contact form answers', /received|Too many/.test(sent), sent);

check('no browser errors', problems.length === 0, problems.slice(0, 5).join(' | '));
await browser.close();
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
