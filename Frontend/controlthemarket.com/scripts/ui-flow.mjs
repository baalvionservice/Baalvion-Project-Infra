// One campaign clicked through all three portals: brief, price, payment, a creator's post, checked views, reward.
// Needs a fresh local stack, the website on :3130 and e2e/journey.js run once. Usage: node scripts/ui-flow.mjs <screenshot folder>
import { createRequire } from 'node:module';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const require = createRequire(path.resolve(import.meta.dirname, '../../../package.json'));
const { chromium } = require('@playwright/test');

const BASE = 'http://localhost:3130';
const shots = process.argv[2] || '.';
const browser = await chromium.launch();
const problems = [];
let step = 'start';
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : ` :: ${extra}`}`); };

const signIn = async (who, to) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  page.on('pageerror', (e) => problems.push(`${page.url()} ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/401|429/.test(m.text())) problems.push(`${page.url()} ${m.text()}`); });
  page.on('dialog', (d) => d.accept());
  page.setDefaultTimeout(20000);
  await page.goto(`${BASE}/login?next=${to}`);
  await page.getByLabel('Email').fill(`${who}@example.com`);
  await page.getByLabel('Password').fill('Str0ng-Passw0rd!9x');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(`**${to}`);
  return page;
};
const button = (page, name) => page.getByRole('button', { name, exact: true });
const menu = (page, name) => page.locator('.side').getByRole('button', { name: new RegExp(`^${name}(,|$)`) }).click();
const segment = (page, name) => page.locator('.segments').getByRole('button', { name: new RegExp(`^${name}`) }).click();
const row = (page, text) => page.getByRole('row', { name: new RegExp(text) });
const openCampaign = async (page) => { await menu(page, 'Campaigns'); await row(page, 'Flow campaign').getByRole('button', { name: 'Open' }).click(); await page.getByRole('heading', { name: 'Flow campaign' }).waitFor(); };
const shot = (page, name) => page.screenshot({ path: path.join(shots, `${name}.png`), fullPage: true });
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

const sample = path.join(shots, 'flow.mp4');
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=720x1280:rate=30', '-t', '4', '-pix_fmt', 'yuv420p', sample]);

try {
  const staff = await signIn('boss', '/admin');
  const brand = await signIn('brand', '/brand');
  const creator = await signIn('creator', '/creator');

  step = 'staff add credits';
  await menu(staff, 'Plans and credits');
  await staff.getByLabel('Company').selectOption({ label: 'Testbrand' });
  await staff.getByLabel(/a minus number/).fill('3');
  await staff.getByLabel('Reason').fill('Flow test');
  await staff.getByLabel('Payment reference').fill(`FLOW-${Date.now()}`);
  await button(staff, 'Add credits').click();
  await staff.getByText('Recorded.').waitFor();

  step = 'brand writes the brief and sends a video';
  await menu(brand, 'New campaign');
  await brand.getByLabel('Campaign title').fill('Flow campaign');
  await brand.getByLabel('Goal').fill('Click the whole flow through');
  await brand.getByLabel(/^Brief/).fill('A campaign that the flow check takes from brief to reward.');
  await brand.getByLabel('YouTube').check();
  await brand.getByLabel('Start date').fill(day(-1));
  await brand.getByLabel('End date').fill(day(20));
  await brand.getByLabel(/Budget you have in mind/).fill('50000');
  await button(brand, 'Save draft').click();
  await brand.getByText('Saved as a draft.').waitFor();
  await openCampaign(brand);
  await brand.getByLabel(/Upload your video/).setInputFiles(sample);
  await brand.getByLabel(/I own this video/).check();
  await button(brand, 'Upload').click();
  await brand.getByText('Uploaded.').waitFor();
  await brand.getByLabel('Classic').uncheck();
  await brand.getByLabel('Yellow label').check();
  await brand.getByLabel(/Opening lines/).fill('See the new one');
  check('the count is shown before credits are spent', await brand.getByText('This makes 1 version and uses 1 credit.').isVisible());
  await button(brand, 'Make versions').click();
  await brand.getByRole('button', { name: /Approve all 1/ }).waitFor({ timeout: 120000 });
  check('the chosen look is made and named', await brand.getByText('Yellow label · 9:16').first().isVisible());
  await brand.getByRole('button', { name: /Approve all 1/ }).click();
  await button(brand, 'Send for review').click();
  await brand.getByText('We are checking it').waitFor();
  check('brand sends a campaign with an approved version', true);

  step = 'staff price it';
  await openCampaign(staff);
  await button(staff, 'Set a price').click();
  await button(staff, 'Send price to brand').click();
  await staff.getByText('Waiting for brand').waitFor();
  check('staff send a price', true);

  step = 'brand approves';
  await brand.reload();
  await brand.getByLabel(/I approve this price/).check();
  await shot(brand, 'brand-price');
  await button(brand, 'Approve price').click();
  await brand.getByText('Waiting for payment').waitFor();
  check('brand approves the price', true);

  step = 'staff record the money and start';
  await staff.reload();
  await segment(staff, 'Money');
  await staff.getByLabel('Amount (₹)').first().fill('50000');
  await staff.getByLabel('Bank or provider reference').fill(`FLOWPAY-${Date.now()}`);
  await button(staff, 'Record').click();
  await button(staff, 'Start campaign').click();
  await staff.getByText('Running', { exact: true }).waitFor();
  check('money recorded and campaign started', true);

  step = 'creator applies';
  await menu(creator, 'Campaigns');
  const card = creator.locator('article', { hasText: 'Flow campaign' });
  await card.getByRole('button', { name: 'View brief and rules' }).click();
  await card.getByLabel(/I accept these campaign rules/).check();
  await card.getByRole('button', { name: 'Apply' }).click();
  await card.getByText('Applied').waitFor();
  await shot(creator, 'creator-campaigns-data');
  check('creator applies', true);

  step = 'staff accept';
  await menu(staff, 'Review queue');
  await segment(staff, 'Applications');
  await row(staff, 'Flow campaign').getByRole('button', { name: 'Accept' }).click();
  await row(staff, 'Flow campaign').getByText('Accepted').waitFor();
  check('staff accept the creator', true);

  step = 'creator takes a video and posts';
  await menu(creator, 'My videos');
  await creator.getByRole('button', { name: /Get a video from Testbrand: Flow campaign/ }).click();
  await creator.getByLabel('Video link').fill(`https://youtu.be/flow${String(Date.now()).slice(-7)}`);
  await creator.getByLabel('Date published').fill(day(0));
  await creator.getByLabel(/The post is labelled/).check();
  await shot(creator, 'creator-videos-data');
  await button(creator, 'Send the link').click();
  await menu(creator, 'My posts');
  await row(creator, 'Flow campaign').waitFor();
  check('creator takes a video and sends the link', true);

  step = 'staff approve the post';
  await segment(staff, 'Posts');
  await row(staff, 'Flow campaign').getByRole('button', { name: 'Approve' }).click();
  await row(staff, 'Flow campaign').getByText('Approved').waitFor();
  check('staff approve the post', true);

  step = 'creator reports views';
  await row(creator, 'Flow campaign').getByRole('button', { name: 'Report views' }).click();
  await creator.getByLabel('Views shown by the platform now').fill('1200000');
  await creator.getByLabel(/screenshot/).fill('https://example.com/proof.png');
  await button(creator, 'Send for checking').click();
  await creator.getByText(/^Received/).waitFor();
  await shot(creator, 'creator-posts-data');

  step = 'staff confirm the views';
  await segment(staff, 'View counts');
  await row(staff, 'Flow campaign').getByRole('button', { name: 'Verify' }).click();
  await row(staff, 'Flow campaign').getByText('Verified').waitFor();
  check('staff confirm the views', true);

  step = 'creator sees the reward';
  await menu(creator, 'Earnings');
  await creator.getByText('Payable after the dispute window').waitFor();
  await creator.locator('.stat', { hasText: 'Approved' }).getByText('₹12,000').waitFor();
  await shot(creator, 'creator-earnings-data');
  check('creator sees ₹12,000 for 1,200,000 views', true);
  await menu(creator, 'Home');
  await creator.getByRole('heading', { name: 'Needs your action' }).waitFor();
  await creator.waitForTimeout(900);
  await shot(creator, 'creator-home-data');

  step = 'brand sees the results';
  await openCampaign(brand);
  await brand.locator('.facts-row').getByText('1,200,000').waitFor();
  await segment(brand, 'Creator posts');
  await brand.getByRole('row', { name: /maya/ }).waitFor();
  await shot(brand, 'brand-results');
  check('brand sees the verified views and the post', true);
  await brand.emulateMedia({ media: 'print' });
  const printed = await brand.evaluate(() => ['.side', '.top', '.facts-row'].map((q) => getComputedStyle(document.querySelector(q)).display !== 'none'));
  check('a printed report leaves out the menu', printed.join() === 'false,false,true', printed);
} catch (e) {
  check(step, false, e.message.split('\n').slice(0, 4).join(' | '));
}

check('no browser errors', problems.length === 0, problems.slice(0, 5).join(' | '));
await browser.close();
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
