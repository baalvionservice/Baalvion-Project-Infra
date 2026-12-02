// A real sign-up, save, re-check, remove and log-out in a real browser, against the local site, auth service and research service.
// Needs the stack running (site on 3045, auth on 3101, research service on 3106). Run: node scripts/e2e-accounts.cjs
const fs = require('fs');
const path = require('path');
const { chromium } = require(require.resolve('@playwright/test', { paths: ['D:/Company Data/Baalvion-media-publishing'] }));

const base = 'http://localhost:3045';
const out = path.join(__dirname, '..', 'shots');
fs.mkdirSync(out, { recursive: true });
let failures = 0;
const check = (label, ok) => { if (!ok) failures += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`); };

(async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  const email = `tester.${Date.now()}@example.com`;
  const password = 'a-long-test-password-1';
  try {
    // Protected page sends a visitor to log in.
    await page.goto(`${base}/account`);
    await page.waitForURL(/\/login/, { timeout: 20000 });
    check('a signed-out visitor is sent to log in', true);

    // Sign up (with the checks a visitor would meet first).
    await page.goto(`${base}/signup?next=%2Fexplore%3Fq%3Dhow%2Bto%2Bstop%2Boverspending%26country%3DUS%26lang%3Den`);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('short');
    await page.getByLabel('Confirm password').fill('short');
    await page.getByRole('button', { name: 'Create account' }).click();
    check('a short password is refused', (await page.locator('main [role="alert"]').textContent()).includes('12 characters'));
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm password').fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();
    check('the terms must be accepted', (await page.locator('main [role="alert"]').textContent()).includes('18 or older'));
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Create account' }).click();

    // Lands on the page it came from, signed in.
    await page.waitForURL(/\/explore\?q=how/, { timeout: 30000 });
    await page.getByRole('button', { name: 'Log out' }).first().waitFor({ timeout: 20000 });
    check('after sign-up the header shows the account', (await page.getByRole('link', { name: 'My keywords' }).count()) > 0);
    await page.getByText('What ranks, in the order YouTube showed it').waitFor({ timeout: 90000 });

    // Save it from the result page.
    await page.getByRole('button', { name: 'Save this keyword' }).click();
    await page.getByText('Saved', { exact: true }).waitFor({ timeout: 20000 });
    check('the keyword is saved from the result page', true);
    await page.screenshot({ path: path.join(out, 'acct-1-result-saved.png') });

    // It shows in the account, and survives a reload (the session is restored).
    await page.goto(`${base}/account`);
    await page.getByRole('link', { name: 'how to stop overspending' }).waitFor({ timeout: 20000 });
    await page.reload();
    await page.getByRole('link', { name: 'how to stop overspending' }).waitFor({ timeout: 20000 });
    check('the saved keyword is listed and the session survives a reload', true);
    check('it carries the saved score', (await page.locator('tbody tr').first().textContent()).match(/\d+\/100/) !== null);
    await page.screenshot({ path: path.join(out, 'acct-2-my-keywords.png') });

    // Re-check (a saved answer, so no YouTube units), then remove.
    await page.getByRole('button', { name: /Re-check|Check/ }).first().click();
    await page.waitForTimeout(1500);
    check('re-checking works without an error', (await page.locator('main [role="alert"]').count()) === 0);
    await page.getByRole('button', { name: /Remove how to stop overspending/ }).click();
    await page.getByText('No saved keywords yet').waitFor({ timeout: 20000 });
    check('removing empties the list', true);

    // Log out ends the session.
    await page.getByRole('button', { name: 'Log out' }).last().click();
    await page.waitForURL(/\/login/, { timeout: 20000 });
    await page.goto(`${base}/account`);
    await page.waitForURL(/\/login/, { timeout: 20000 });
    check('after logging out the account page is closed again', true);

    // Logging in again with the same details works.
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await page.waitForURL(/\/account/, { timeout: 30000 });
    check('logging in again works', true);
    await page.getByRole('button', { name: 'Log out' }).first().click();
    // A wrong password is refused with a clear message.
    await page.goto(`${base}/login`);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill('not-the-password-123');
    await page.getByRole('button', { name: 'Log in' }).click();
    await page.locator('main [role="alert"]').waitFor({ timeout: 20000 });
    check('a wrong password is refused', (await page.locator('main [role="alert"]').textContent()).length > 5);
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
