// What a new person does: register, verify the email, fill the forms, forget the password and reset it.
// Also the privacy page, the contact form and the moving home page. Needs a fresh local stack started with
// CTM_REQUIRE_VERIFIED_EMAIL=true CTM_LOCAL_SMTP_PORT=3992, and the website on :3130.
// Usage: node scripts/ui-signup.mjs <screenshot folder>
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';

const repo = path.resolve(import.meta.dirname, '../../..');
const { chromium } = createRequire(path.join(repo, 'package.json'))('@playwright/test');

const BASE = 'http://localhost:3130';
const shots = process.argv[2] || '.';
const browser = await chromium.launch();
const problems = [];
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : ` :: ${extra}`}`); };
const run = Date.now();
const PASSWORD = 'Str0ng-Passw0rd!9x';
const CHANGED = 'An0ther-Passw0rd!7q';

// A small mail server, so the test reads the very emails the person would get.
const inbox = [];
const decode = (raw) => raw
  .replace(/Content-Transfer-Encoding: base64[\s\S]*?\r\n\r\n([A-Za-z0-9+/=\r\n]+?)\r\n--/g, (m, body) => Buffer.from(body, 'base64').toString('utf8'))
  .replace(/=\r\n/g, '').replace(/=3D/g, '=').replace(/&amp;/g, '&');
const mail = net.createServer((socket) => {
  let buffer = ''; let message = null; let to = '';
  socket.on('error', () => {});
  socket.write('220 local\r\n');
  socket.on('data', (chunk) => {
    buffer += chunk;
    if (message !== null) {
      const end = buffer.indexOf('\r\n.\r\n');
      if (end < 0) return;
      inbox.push({ to, text: decode(buffer.slice(0, end)) });
      buffer = buffer.slice(end + 5); message = null;
      socket.write('250 kept\r\n');
    }
    let line;
    while (message === null && (line = buffer.indexOf('\r\n')) >= 0) {
      const command = buffer.slice(0, line); buffer = buffer.slice(line + 2);
      if (/^RCPT TO/i.test(command)) to = command.match(/<([^>]*)>/)?.[1] ?? '';
      if (/^DATA/i.test(command)) { message = ''; socket.write('354 go\r\n'); }
      else if (/^QUIT/i.test(command)) socket.end('221 bye\r\n');
      else socket.write('250 ok\r\n');
    }
  });
});
await new Promise((resolve) => mail.listen(Number(process.env.CTM_LOCAL_SMTP_PORT || 3992), '127.0.0.1', resolve));

/** The one-time link in the newest email to this address. */
async function emailLink(address, kind) {
  for (let i = 0; i < 60; i += 1) {
    const links = inbox.filter((m) => m.to === address)
      .flatMap((m) => m.text.match(new RegExp(`https?://[^\\s"'<>]+/${kind}\\?token=[\\w%.-]+(&[\\w=&]+)?`, 'g')) ?? []);
    if (links.length) return links.at(-1);
    await new Promise((r) => setTimeout(r, 250));
  }
  return '';
}
const open = async () => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  page.on('pageerror', (e) => problems.push(`${page.url()} ${e.message}`));
  // Refusals that the steps below cause on purpose show up as failed requests.
  page.on('console', (m) => { if (m.type() === 'error' && !/40[0139]|429/.test(m.text())) problems.push(`${page.url()} ${m.text()}`); });
  page.setDefaultTimeout(15000);
  return page;
};
const button = (page, name) => page.getByRole('button', { name, exact: true });
const menu = (page, name) => page.locator('.side').getByRole('button', { name: new RegExp(`^${name}(,|$)`) }).click();
const says = async (page, text) => page.getByText(text).first().waitFor({ timeout: 10000 }).then(() => true, () => false);
const shot = (page, name) => page.screenshot({ path: path.join(shots, `${name}.png`), fullPage: true });

async function join(email, to) {
  const page = await open();
  await page.goto(`${BASE}/register?next=${to}`);
  await page.getByLabel('Your name').fill('New Person');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await button(page, 'Create account').click();
  await page.waitForURL(`**${to}`);
  return page;
}
async function verify(page, label, address) {
  check(`${label}: is told to verify the email`, await says(page, 'Verify your email first.'));
  const link = await emailLink(address, 'verify-email');
  check(`${label}: the email link opens this site`, link.startsWith(`${BASE}/verify-email?token=`), link);
  const other = await page.context().newPage();
  await other.goto(link);
  await button(other, 'Verify my email').click();
  check(`${label}: the link verifies the address`, await says(other, 'Email verified.'));
  await other.close();
  await button(page, 'I have opened the link').click();
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.waitForTimeout(800);
  check(`${label}: the reminder goes away`, await page.getByText('Verify your email first.').count() === 0);
}

try {
  // ---- A new creator ----
  const creatorEmail = `newcreator${run}@example.com`;
  const creator = await join(creatorEmail, '/creator');
  await verify(creator, 'creator', creatorEmail);
  await creator.getByLabel('Creator name').fill('New Creator');
  await creator.getByLabel('Handle (shown to brands)').fill(`new${run}`.slice(0, 30));
  await creator.getByLabel('Contact email').fill(creatorEmail);
  await creator.getByLabel('Main content language').selectOption('English');
  await creator.getByLabel('I am 18 or older.').check();
  await creator.getByLabel(/I accept the creator terms/).check();
  await button(creator, 'Save profile').click();
  await creator.waitForTimeout(1200);
  await menu(creator, 'Social accounts');
  await creator.getByLabel('Public profile link').fill(`https://www.youtube.com/@new${run}`);
  await button(creator, 'Add account').click();
  check('creator: saves a profile, adds a social account and gets a code', await says(creator, /BR-[0-9A-F]{8}/));
  await menu(creator, 'Payout details');
  await creator.getByLabel('Legal name on the account').fill('New Creator');
  await creator.getByLabel('UPI ID').fill('newcreator@okbank');
  await button(creator, 'Save payout details').click();
  check('creator: saves payout details, shown shortened', await says(creator, /ne\*\*\*@okbank/));
  await shot(creator, 'signup-creator-payout');

  // ---- A new brand ----
  const brandEmail = `newbrand${run}@example.com`;
  const brand = await join(brandEmail, '/brand');
  await verify(brand, 'brand', brandEmail);
  await menu(brand, 'Company');
  await brand.getByLabel('Brand name', { exact: true }).fill(`New Brand ${run}`);
  await brand.getByLabel('Legal company name').fill('New Brand Private Limited');
  await brand.getByLabel('Billing email').fill(brandEmail);
  await button(brand, 'Save company').click();
  check('brand: saves company details', await says(brand, 'Saved.'));
  await shot(brand, 'signup-brand-company');
  await menu(brand, 'New campaign');
  await brand.getByLabel('Campaign title').fill('First campaign');
  await brand.getByLabel('Goal').fill('See that a new brand can start');
  await brand.getByLabel(/^Brief/).fill('A first brief written by a brand that has just joined.');
  await brand.getByLabel('YouTube').check();
  await brand.getByLabel('Start date').fill(new Date().toISOString().slice(0, 10));
  await brand.getByLabel('End date').fill(new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10));
  await brand.getByLabel(/Budget you have in mind/).fill('25000');
  await button(brand, 'Save draft').click();
  check('brand: saves company details and a first campaign', await says(brand, 'Saved as a draft.'));
  await shot(brand, 'signup-brand-campaign');

  // ---- Signing in again, and a forgotten password ----
  const page = await open();
  await page.goto(`${BASE}/register?next=/creator`);
  await page.getByLabel('Your name').fill('Again');
  await page.getByLabel('Email').fill(creatorEmail);
  await page.getByLabel('Password').fill(PASSWORD);
  await button(page, 'Create account').click();
  check('the same email cannot register twice', await says(page, /already registered/i));
  await page.goto(`${BASE}/login?next=/creator`);
  await page.getByLabel('Email').fill(creatorEmail);
  await page.getByLabel('Password').fill('not-the-password');
  await button(page, 'Sign in').click();
  check('a wrong password is refused with a message', await says(page, /invalid|incorrect|wrong/i));
  await page.goto(`${BASE}/forgot-password`);
  await page.getByLabel('Email').fill(creatorEmail);
  await button(page, 'Send reset link').click();
  check('asks for a reset link', await says(page, 'a reset link is on its way'));
  const reset = await emailLink(creatorEmail, 'reset-password');
  check('the reset link opens this site', reset.startsWith(`${BASE}/reset-password?token=`), reset);
  await page.goto(reset);
  await page.getByLabel('New password').fill(CHANGED);
  await button(page, 'Set password').click();
  check('sets a new password', await says(page, 'Password changed.'));
  await page.goto(`${BASE}/login?next=/creator`);
  await page.getByLabel('Email').fill(creatorEmail);
  await page.getByLabel('Password').fill(CHANGED);
  await button(page, 'Sign in').click();
  await page.waitForURL('**/creator');
  check('signs in with the new password', await says(page, 'Social accounts'));
  await page.getByRole('button', { name: /Sign out/ }).first().click();
  await page.waitForURL('**/login?next=/*');
  await page.goto(`${BASE}/creator`);
  await page.waitForURL('**/login?next=/creator');
  check('after signing out the portal asks to sign in', true);

  // ---- The privacy page and the contact form ----
  await page.goto(`${BASE}/policies/privacy`);
  await page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'Delete your data' }).click();
  check('privacy: the list of headings jumps to the section', page.url().endsWith('#delete-your-data'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/policies/privacy`);
  check('privacy: fits a phone', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await shot(page, 'privacy-phone');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${BASE}/contact`);
  await page.getByLabel(/name/i).first().fill('New Person');
  await page.getByLabel(/email/i).first().fill(creatorEmail);
  await page.getByLabel(/message/i).fill('Please delete my data. This is a test message.');
  await page.getByRole('button', { name: /send/i }).click();
  check('contact form sends', await says(page, /received|thank/i));

  // ---- The moving home page ----
  const home = await open();
  await home.goto(BASE);
  await home.locator('.fan').scrollIntoViewIfNeeded();
  await home.waitForTimeout(2500);
  const clips = await home.evaluate(() => [...document.querySelectorAll('.fan video')].map((v) => v.currentTime > 0 && !v.paused));
  check('home: all seven clips are playing', clips.length === 7 && clips.every(Boolean), JSON.stringify(clips));
  await home.screenshot({ path: path.join(shots, 'home-ugc.png') });
  const chosen = () => home.locator('.seg button[aria-pressed="true"]').innerText();
  const first = await chosen();
  await home.mouse.move(5, 5);
  await home.waitForTimeout(7800);
  check('home: the tabs move on by themselves', (await chosen()) !== first, first);
  await home.getByRole('button', { name: 'Podcast' }).click();
  await home.waitForTimeout(2000);
  await home.screenshot({ path: path.join(shots, 'home-podcast.png') });
  await home.waitForTimeout(7500);
  check('home: a chosen tab stays', (await chosen()) === 'Podcast', await chosen());
} catch (err) {
  check('the script ran to the end', false, err.message.split('\n').slice(0, 4).join(' | '));
  for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: path.join(shots, `failed-${i}.png`) }).catch(() => {});
}
check('no browser errors', problems.length === 0, problems.join(' | '));
await browser.close();
mail.close();
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
