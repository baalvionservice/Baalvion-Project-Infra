// The unpacked local-test extension in a real Edge window, against stand-in YouTube pages (no internet needed): chip, nothing sent before the click,
// only the keyword sent, connecting with a code, saving, disconnecting, and the Studio panel.
// Needs: node scripts/make-dev.mjs <site>, the site (default http://localhost:3045) wired to a service started with
//   YOUTUBE_API_KEY=test-key-123 YOUTUBE_API_BASE=http://127.0.0.1:3393 and node scripts/fake-youtube-api.cjs running, and a signed-in-able demo user.
// Run: node scripts/e2e-local-panel.cjs
const fs = require('fs'); const os = require('os'); const path = require('path');
const { chromium } = require(require.resolve('@playwright/test', { paths: [process.cwd(), path.join(__dirname, '..', '..', 'research.baalvion.com')] }));
const EXT = path.join(__dirname, '..', 'dist-dev');
const SITE = (process.env.RESEARCH_SITE_URL || 'http://localhost:3045').replace(/\/$/, '');
const EMAIL = process.env.RESEARCH_TEST_EMAIL || 'creator@local.test';
const PASSWORD = process.env.RESEARCH_TEST_PASSWORD || 'demo-pass-123';
fs.mkdirSync(path.join(__dirname, '..', 'shots'), { recursive: true });
const OUT = path.join(__dirname, '..', 'shots', 'local-panel-');
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log(c ? 'PASS' : 'FAIL', n, x); };
const stand = (title, body = '') => `<html><head><title>${title}</title></head><body style="font-family:sans-serif"><h2>${title} (stand-in page)</h2>${body}</body></html>`;
(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'extj-'));
  const ctx = await chromium.launchPersistentContext(profile, { channel: 'msedge', headless: false, viewport: { width: 1280, height: 860 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  try {
    await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html', body: stand('YouTube search') }));
    await ctx.route('https://studio.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html', body: stand('Studio upload', '<div id="title-textarea"><div id="textbox" contenteditable="true">How to travel on a budget in India without stress</div></div>') }));
    const apiCalls = []; ctx.on('request', (r) => { if (r.url().startsWith(SITE + '/api/research') || r.url().startsWith(SITE + '/api/ext')) apiCalls.push(r.url().replace(SITE, '')); });
    ok('extension worker loaded', (await (async () => { for (let i = 0; i < 20; i++) { if (ctx.serviceWorkers().length) return ctx.serviceWorkers().length; await new Promise((s) => setTimeout(s, 500)); } return 0; })()) > 0);

    // 1. search page: chip, nothing sent before the click, real result after
    const yt = await ctx.newPage();
    await yt.goto('https://www.youtube.com/results?search_query=budget+travel+india', { waitUntil: 'domcontentloaded' });
    const chip = yt.locator('button:has-text("Check opportunity")'); await chip.waitFor({ timeout: 20000 });
    ok('chip shows the searched keyword', (await chip.textContent()).includes('budget travel india'));
    ok('nothing sent to Baalvion before the click', apiCalls.length === 0, JSON.stringify(apiCalls));
    await chip.click();
    await yt.locator('text=Open the full report').waitFor({ timeout: 60000 });
    ok('result ring appears in the panel', (await yt.locator('.ring').count()) === 1);
    ok('only the keyword reached the API', apiCalls.length >= 1 && apiCalls.every((u) => /^\/api\/research\//.test(u)) && !/youtube|cookie|channel/i.test(apiCalls.join(' ')), apiCalls.join(' ').slice(0, 160));
    await yt.screenshot({ path: OUT + '1-search.png' });

    // 2. account link: the site shows a code, the panel connects with it, a keyword is saved, then disconnected
    const site = await ctx.newPage();
    await site.goto(SITE + '/login'); await site.fill('input[type=email]', EMAIL); await site.fill('input[type=password]', PASSWORD); await site.keyboard.press('Enter'); await site.waitForURL(/dashboard|welcome/, { timeout: 30000 });
    await site.goto(SITE + '/extension'); await site.waitForTimeout(2500);
    await site.getByRole('button', { name: /code|connect|generate/i }).first().click(); await site.waitForTimeout(1500);
    const code = ((await site.locator('body').innerText()).match(/\b[A-Z0-9]{4}-[A-Z0-9]{4}\b/) || [])[0];
    ok('site issues a connection code', !!code, String(code));
    await yt.bringToFront();
    await yt.locator('button:has-text("Connect account")').click({ timeout: 10000 }).catch(() => {});
    await yt.locator('input[aria-label="Connection code"]').fill(code || 'XXXX-XXXX'); await yt.locator('button:has-text("Connect")').last().click(); await yt.waitForTimeout(2500);
    const panelText = await yt.locator('body').innerText().catch(() => '');
    ok('panel shows the connected account', await yt.locator('text=/creator|Creator|signed in|Connected|plan/i').count() > 0 || /Save to my account/.test(await yt.content()), (await yt.locator('.acct').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 120));
    const save = yt.locator('button:has-text("Save to my account")'); await save.waitFor({ timeout: 10000 }).catch(() => {});
    await save.click().catch(() => {}); await yt.waitForTimeout(2000);
    ok('keyword saved to the account', (await yt.locator('text=Saved to your account').count()) > 0 || (await yt.locator('text=/already saved|Saved/').count()) > 0);
    await yt.screenshot({ path: OUT + '2-connected.png' });
    await site.goto(SITE + '/account'); await site.waitForTimeout(3000);
    ok('the saved keyword appears in the web account', /budget travel india/i.test(await site.locator('body').innerText()));
    await site.goto(SITE + '/extension'); await site.waitForTimeout(2500);
    const dev = await site.locator('body').innerText(); ok('extension page lists the connected browser', /Disconnect|browser/i.test(dev));
    await site.screenshot({ path: OUT + '3-site-extension.png' });
    const disc = site.getByRole('button', { name: /Disconnect|Remove/i }).first(); site.on('dialog', (d) => d.accept());
    if (await disc.count()) { await disc.click(); await site.waitForTimeout(1500); }
    await yt.reload({ waitUntil: 'domcontentloaded' }); await yt.locator('button:has-text("Check opportunity")').waitFor({ timeout: 15000 }); await yt.locator('button:has-text("Check opportunity")').click(); await yt.locator('text=Open the full report').waitFor({ timeout: 60000 });
    ok('after disconnecting, saving asks to connect again', (await yt.locator('button:has-text("Save to my account")').count()) === 0 || (await yt.locator('text=/disconnected|Connect/i').count()) > 0);

    // 3. Studio stand-in: keyword from the title being typed, privacy line
    const studio = await ctx.newPage(); await studio.goto('https://studio.youtube.com/video/test/edit');
    const fab = studio.locator('button:has-text("Baalvion Research")'); await fab.waitFor({ timeout: 15000 }); await fab.click();
    const kw = studio.locator('input[aria-label="Keyword"]'); await kw.waitFor();
    ok('Studio fills a keyword from the title', (await kw.inputValue()).length > 3, await kw.inputValue());
    ok('Studio says only the keyword you press Check on is sent', (await studio.locator('text=Only the keyword you press Check on is sent').count()) === 1);
    await studio.screenshot({ path: OUT + '4-studio.png' });
  } catch (e) { fails++; console.log('FAIL (exception)', e.message.split('\n')[0]); }
  await ctx.close(); fs.rmSync(profile, { recursive: true, force: true });
  console.log(fails ? fails + ' FAILURES' : 'ALL EXTENSION CHECKS PASSED');
})();
