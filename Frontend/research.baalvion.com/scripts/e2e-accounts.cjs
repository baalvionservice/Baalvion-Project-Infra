// A real sign-up with email verification, saving, re-check, removal and log-out in a real browser, against the local site, sign-in
// service and research service. Also checks how the Google button is wired (the real Google round trip needs Google credentials).
// Needs the stack running with MAIL_DEV_LOG_LINKS=true on the sign-in service (it prints the link it would have emailed).
// Run: node scripts/e2e-accounts.cjs
const fs = require('fs');
const path = require('path');
const { chromium } = require(require.resolve('@playwright/test', { paths: ['D:/Company Data/Baalvion-media-publishing'] }));

const base = 'http://localhost:3045';
const authLog = 'C:/Baalvion Media Agency/06_Tools/admin-local/state/auth.log';
const out = path.join(__dirname, '..', 'shots');
fs.mkdirSync(out, { recursive: true });
let failures = 0;
const check = (label, ok) => { if (!ok) failures += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`); };

/** The newest verification link the sign-in service "sent" to this address (printed in development instead of emailing). */
function latestLink(email) {
  let to = null; let link = null;
  for (const line of fs.readFileSync(authLog, 'utf8').split('\n')) {
    const m = line.match(/\[Mailer DEV\] To: (\S+) \|/);
    if (m) to = m[1];
    const l = line.match(/MAIL_DEV_LOG_LINKS is on — link: (\S+)/);
    if (l && to === email) link = l[1];
  }
  return link;
}

(async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  const email = `tester.${Date.now()}@example.com`;
  const password = 'a-long-test-password-1';
  const alert = () => page.locator('main [role="alert"]');
  try {
    await page.goto(`${base}/account`);
    await page.waitForURL(/\/login/, { timeout: 20000 });
    check('a signed-out visitor is sent to log in', true);

    // The button follows what the sign-in service says. With the Google keys loaded it is offered.
    await page.getByRole('link', { name: 'Continue with Google' }).waitFor({ timeout: 20000 });
    check('the Google button is offered because the sign-in service has Google keys', true);

    // Sign up.
    await page.goto(`${base}/signup?next=%2Fexplore%3Fq%3Dhow%2Bto%2Bstop%2Boverspending%26country%3DUS%26lang%3Den`);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('short');
    await page.getByLabel('Confirm password').fill('short');
    await page.getByRole('button', { name: 'Create account' }).click();
    check('a short password is refused', (await alert().textContent()).includes('12 characters'));
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm password').fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();
    check('the terms must be accepted', (await alert().textContent()).includes('18 or older'));
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Create account' }).click();

    // A new account lands on its own page with the verification notice.
    await page.waitForURL(/\/account\?welcome=1/, { timeout: 30000 });
    await page.getByText('Please verify your email address').waitFor({ timeout: 20000 });
    check('a new account is asked to verify its email', (await page.getByText(`We sent a link to ${email}`).count()) === 1);
    await page.screenshot({ path: path.join(out, 'acct-0-verify-notice.png') });

    // Until verified, saving is closed. (The service refuses it too: see the backend tests.)
    await page.goto(`${base}/explore?q=how+to+stop+overspending&country=US&lang=en`);
    await page.getByText('What ranks, in the order YouTube showed it').waitFor({ timeout: 90000 });
    // The session loads a moment after the results, so wait for the note rather than counting at once.
    await page.getByText('Verify your email to save keywords').waitFor({ timeout: 20000 });
    check('Save is replaced by a note until the email is verified', (await page.getByRole('button', { name: 'Save this keyword' }).count()) === 0);

    // The link points back to this site (not another Baalvion product) and verifies the account.
    await page.goto(`${base}/account`);
    await page.getByRole('button', { name: 'Send the link again' }).click();
    await page.getByText('Sent, check your inbox').waitFor({ timeout: 20000 });
    check('a new link can be requested', true);
    await page.waitForTimeout(800);
    const link = latestLink(email);
    check('the emailed link points to the research site', Boolean(link) && link.startsWith(`${base}/verify-email?token=`));
    await page.goto(link);
    await page.getByText('Email verified').waitFor({ timeout: 30000 });
    check('the link verifies the email', true);
    await page.screenshot({ path: path.join(out, 'acct-0b-verified.png') });
    await page.getByRole('link', { name: 'Go to my keywords' }).click();
    await page.getByRole('heading', { name: 'My keywords' }).waitFor({ timeout: 20000 });
    check('the notice is gone once verified', (await page.getByText('Please verify your email address').count()) === 0);

    // An old or tampered link is refused clearly.
    const stranger = await context.newPage();
    await stranger.goto(`${base}/verify-email?token=not-a-real-token`);
    await stranger.getByText('We could not verify that link').waitFor({ timeout: 20000 });
    check('a bad link is refused clearly', true);
    await stranger.close();

    // Now saving works.
    await page.goto(`${base}/explore?q=how+to+stop+overspending&country=US&lang=en`);
    await page.getByText('What ranks, in the order YouTube showed it').waitFor({ timeout: 90000 });
    await page.getByRole('button', { name: 'Save this keyword' }).click();
    await page.getByText('Saved', { exact: true }).waitFor({ timeout: 20000 });
    check('the keyword is saved once the email is verified', true);
    await page.goto(`${base}/account`);
    await page.getByRole('link', { name: 'how to stop overspending' }).waitFor({ timeout: 20000 });
    await page.reload();
    await page.getByRole('link', { name: 'how to stop overspending' }).waitFor({ timeout: 20000 });
    check('it is listed and the session survives a reload', true);
    await page.getByRole('button', { name: /Re-check|Check/ }).first().click();
    await page.waitForTimeout(1500);
    check('re-checking works without an error', (await alert().count()) === 0);
    await page.getByRole('button', { name: /Remove how to stop overspending/ }).click();
    await page.getByText('No saved keywords yet').waitFor({ timeout: 20000 });
    check('removing empties the list', true);

    // Log out, log in again, wrong password.
    await page.getByRole('button', { name: 'Log out' }).last().click();
    await page.waitForURL(/\/login/, { timeout: 20000 });
    await page.goto(`${base}/account`);
    await page.waitForURL(/\/login/, { timeout: 20000 });
    check('after logging out the account page is closed again', true);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await page.waitForURL(/\/account/, { timeout: 30000 });
    check('logging in again works, and stays verified', (await page.getByText('Please verify your email address').count()) === 0);
    await page.getByRole('button', { name: 'Log out' }).first().click();
    await page.goto(`${base}/login`);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill('not-the-password-123');
    await page.getByRole('button', { name: 'Log in' }).click();
    await alert().waitFor({ timeout: 20000 });
    check('a wrong password is refused', (await alert().textContent()).length > 5);

    // Google: the button follows what the service says, points at the right place, and failures are explained.
    const google = await context.newPage();
    await google.goto(`${base}/login?next=%2Faccount`);
    const button = google.getByRole('link', { name: 'Continue with Google' });
    await button.waitFor({ timeout: 20000 });
    const href = await button.getAttribute('href');
    check('the Google button goes to the sign-in start with this site as the return address', href.startsWith('/auth-bff/auth/oauth/google/start?') && href.includes('app=http%3A%2F%2Flocalhost%3A3045') && href.includes('returnTo=%2Faccount'));
    await google.screenshot({ path: path.join(out, 'acct-3-google-button.png') });
    // The start address works through the site and sends the browser to Google's own sign-in with PKCE and state.
    const start = await context.request.get(`${base}${href}`, { maxRedirects: 0 });
    const where = start.headers().location || '';
    const asked = where ? new URL(where) : null;
    check('the start address sends the browser to Google with the right client and PKCE', start.status() === 302 && asked && asked.origin === 'https://accounts.google.com' && asked.searchParams.get('scope') === 'openid email profile' && Boolean(asked.searchParams.get('code_challenge')) && Boolean(asked.searchParams.get('state')));
    await google.goto(`${base}/login?oauth_error=provider_not_configured`);
    await google.getByText('Google sign-in is not set up yet.').waitFor({ timeout: 20000 });
    check('a Google problem is explained on the login page', true);
  } catch (error) {
    failures += 1;
    console.log('FAIL', error.message.split('\n')[0]);
    await page.screenshot({ path: path.join(out, 'acct-failed.png') }).catch(() => {});
  }
  check('no browser errors', problems.length === 0);
  if (problems.length) console.log(problems);
  await browser.close();
  console.log(failures ? `${failures} FAILURES` : 'ALL CHECKS PASSED');
  process.exitCode = failures ? 1 : 0;
})();
