// Loads the local-test build into a real browser, opens a real YouTube search page, and checks a keyword end to end
// (extension -> local site -> research service -> YouTube). Also checks the Studio panel against a stand-in Studio page.
// Needs: node scripts/make-dev.mjs, the site on http://localhost:3045 and the service behind it. Run: node scripts/e2e-live.cjs
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require(require.resolve('@playwright/test', { paths: ['D:/Company Data/Baalvion-media-publishing'] }));

const extension = path.join(__dirname, '..', 'dist-dev');
const out = path.join(__dirname, '..', 'shots');
fs.mkdirSync(out, { recursive: true });
let failures = 0;
const check = (label, ok) => { if (!ok) failures += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`); };

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ext-'));
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'msedge', headless: false, viewport: { width: 1280, height: 860 },
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  try {
    // 1. A real YouTube search page.
    const page = await context.newPage();
    await page.goto('https://www.youtube.com/results?search_query=how+to+stop+overspending', { waitUntil: 'domcontentloaded' });
    // A consent page may appear in some regions; accept it if so.
    const consent = page.getByRole('button', { name: /accept all|i agree/i }).first();
    if (await consent.isVisible({ timeout: 3000 }).catch(() => false)) await consent.click();
    const chip = page.locator('button:has-text("Check opportunity")');
    await chip.waitFor({ timeout: 30000 });
    check('the search chip appears with the keyword searched for', (await chip.textContent()).includes('how to stop overspending'));
    check('nothing was sent before the click', (await page.locator('text=Open the full report').count()) === 0);
    await chip.click();
    await page.locator('text=Open the full report').waitFor({ timeout: 90000 });
    check('a real result appears in the panel', (await page.locator('.ring').count()) === 1);
    check('the opening label is shown', (await page.locator('.pill').first().textContent()).match(/opening|Hard/) !== null);
    await page.screenshot({ path: path.join(out, '1-youtube-search.png') });

    // 2. The Studio panel, on a stand-in for the Studio page (real Studio needs a Google sign-in).
    const studio = await context.newPage();
    await studio.route('https://studio.youtube.com/**', (route) => route.fulfill({
      contentType: 'text/html',
      body: '<html><body style="font-family:sans-serif"><h2>Upload videos (stand-in page)</h2><div id="title-textarea"><div id="textbox" contenteditable="true">How to stop overspending without a strict budget</div></div></body></html>',
    }));
    await studio.goto('https://studio.youtube.com/video/test/edit');
    const fab = studio.locator('button:has-text("Baalvion Research")');
    await fab.waitFor({ timeout: 15000 });
    await fab.click();
    const keyword = studio.locator('input[aria-label="Keyword"]');
    await keyword.waitFor();
    check('Studio fills the keyword from the title being typed', (await keyword.inputValue()) === 'how to stop overspending without');
    check('Studio says only the pressed keyword is sent', (await studio.locator('text=Only the keyword you press Check on is sent').count()) === 1);
    await studio.screenshot({ path: path.join(out, '2-studio-panel.png') });
  } catch (error) {
    failures += 1;
    console.log('FAIL', error.message.split('\n')[0]);
  }
  await context.close();
  fs.rmSync(profile, { recursive: true, force: true });
  console.log(failures ? `${failures} FAILURES` : 'ALL CHECKS PASSED');
  process.exitCode = failures ? 1 : 0;
})();
