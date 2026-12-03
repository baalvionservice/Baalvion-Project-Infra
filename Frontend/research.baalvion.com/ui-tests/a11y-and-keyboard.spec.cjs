// Accessibility, keyboard, print, language and phone checks for the signed-in pages. Runs against a RUNNING site (default http://localhost:3045)
// wired to the local demo stack. Run: pnpm test:ui
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const EMAIL = process.env.RESEARCH_TEST_EMAIL || 'creator@local.test';
const PASSWORD = process.env.RESEARCH_TEST_PASSWORD || 'demo-pass-123';

// axe-core is not a direct dependency; use it when the workspace has it installed, otherwise skip those checks.
function findAxe() {
  try { return require.resolve('axe-core/axe.min.js'); } catch { /* fall through */ }
  let dir = __dirname;
  for (let i = 0; i < 6; i++) {
    const store = path.join(dir, 'node_modules', '.pnpm');
    if (fs.existsSync(store)) { const hit = fs.readdirSync(store).find((d) => d.startsWith('axe-core@')); if (hit) return path.join(store, hit, 'node_modules', 'axe-core', 'axe.min.js'); }
    dir = path.dirname(dir);
  }
  return null;
}
const AXE = findAxe();

test.describe.configure({ mode: 'serial' });
let page;
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.goto('/login');
  await page.fill('input[type=email]', EMAIL); await page.fill('input[type=password]', PASSWORD); await page.keyboard.press('Enter');
  await page.waitForURL(/dashboard|welcome/);
  if (/welcome/.test(page.url())) { await page.locator('.ob-later').click(); await page.waitForURL(/dashboard/); }
});
test.afterAll(async () => { await page.close(); });

const settle = async (p = page) => { await p.waitForTimeout(1500); await expect(p.locator('.skeleton')).toHaveCount(0, { timeout: 20_000 }); };

test('axe finds no WCAG 2.x AA violations on the main pages', async () => {
  test.skip(!AXE, 'axe-core is not installed in this workspace');
  const source = fs.readFileSync(AXE, 'utf8');
  const bad = [];
  for (const r of ['dashboard', 'tracking', 'rank', 'gap', 'compare', 'seo-check', 'projects', 'reports', 'account', 'plan', 'help', 'pricing', 'privacy']) {
    await page.goto('/' + r); await settle(); await page.evaluate(source);
    const found = await page.evaluate(async () => (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } })).violations.map((v) => `${v.id}(${v.nodes.length}) ${v.nodes[0].target.join(' ').slice(0, 60)}`));
    for (const f of found) bad.push(`${r}: ${f}`);
  }
  expect(bad, bad.join('\n')).toEqual([]);
});

test('Go to tool opens with "/" , finds a page by fuzzy name, and Esc closes it', async () => {
  await page.goto('/dashboard'); await settle();
  await page.locator('body').click({ position: { x: 700, y: 400 } });
  await page.keyboard.press('/');
  const dlg = page.getByRole('dialog', { name: 'Go to tool' }); await expect(dlg).toBeVisible();
  await page.keyboard.type('rnk');
  await expect(page.locator('[role=option]').first()).toContainText('Rank tracking');
  await page.keyboard.press('Enter'); await page.waitForURL(/\/rank/); await settle();
  await page.locator('body').click({ position: { x: 700, y: 400 } });
  await page.keyboard.press('Control+K'); await expect(page.getByRole('dialog', { name: 'Go to tool' })).toBeVisible();
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('rail flyout: opens from the keyboard, focus enters it, Esc returns focus to its button', async () => {
  await page.goto('/dashboard'); await settle();
  const area = page.locator('[data-area="seo"]'); await area.focus(); await page.keyboard.press('Enter');
  await expect(area).toHaveAttribute('aria-expanded', 'true');
  expect(await page.evaluate(() => !!document.activeElement.closest('.rail-fly'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('.rail-fly')).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement.getAttribute('data-area'))).toBe('seo');
});

test('dialogs trap Tab inside, Esc closes, and focus returns to the button that opened them', async () => {
  await page.goto('/dashboard'); await settle();
  for (const name of ['Share', 'Send feedback']) {
    const opener = page.getByRole('button', { name, exact: true }); await opener.focus(); await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => !!document.activeElement.closest('[role=dialog]'))).toBe(true); }
    for (let i = 0; i < 3; i++) { await page.keyboard.press('Shift+Tab'); expect(await page.evaluate(() => !!document.activeElement.closest('[role=dialog]'))).toBe(true); }
    await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(opener).toBeFocused();
  }
});

test('every control reached by Tab on the dashboard shows a visible focus ring', async () => {
  await page.goto('/dashboard'); await settle();
  const missing = [];
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    const seen = await page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return true; const s = getComputedStyle(e); return (parseFloat(s.outlineWidth) > 0 && s.outlineStyle !== 'none') || (s.boxShadow && s.boxShadow !== 'none'); });
    if (!seen) missing.push(await page.evaluate(() => `${document.activeElement.tagName}.${String(document.activeElement.className).slice(0, 20)}`));
  }
  expect(missing).toEqual([]);
});

test('printing a page prints its content (it used to print blank)', async () => {
  for (const r of ['dashboard', 'reports']) {
    await page.goto('/' + r); await settle();
    await page.emulateMedia({ media: 'print' });
    expect((await page.locator('body').innerText()).length, r).toBeGreaterThan(300);
    expect(await page.evaluate(() => [...document.querySelectorAll('.rail, .app-top, .help-fab')].filter((e) => getComputedStyle(e).display !== 'none').length)).toBe(0);
    await page.emulateMedia({ media: 'screen' });
  }
});

test('Hindi: the language attribute changes, pages stay usable and do not overflow', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await ctx.addCookies([{ name: 'bv_locale', value: 'hi', url: process.env.RESEARCH_SITE_URL || 'http://localhost:3045' }]);
  const p = await ctx.newPage();
  await p.goto('/login'); await p.fill('input[type=email]', EMAIL); await p.fill('input[type=password]', PASSWORD); await p.keyboard.press('Enter'); await p.waitForURL(/dashboard|welcome/);
  for (const r of ['dashboard', 'rank', 'compare', 'reports', 'plan', 'help']) {
    await p.goto('/' + r); await settle(p);
    expect(await p.evaluate(() => document.documentElement.lang), r).toBe('hi');
    expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), r).toBeLessThanOrEqual(1);
    await expect(p.locator('h1').first()).not.toBeEmpty();
  }
  await ctx.close();
});

test('phone width (390px): no sideways scroll on the new pages, and the flyout fits the screen', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await p.goto('/login'); await p.fill('input[type=email]', EMAIL); await p.fill('input[type=password]', PASSWORD); await p.keyboard.press('Enter'); await p.waitForURL(/dashboard|welcome/);
  for (const r of ['dashboard', 'tracking', 'rank', 'gap', 'compare', 'top-videos', 'strategy', 'seo-check', 'projects', 'audit', 'reports', 'apps', 'plan']) {
    await p.goto('/' + r); await settle(p);
    expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), r).toBeLessThanOrEqual(1);
  }
  await p.goto('/dashboard'); await settle(p);
  await p.locator('[data-area="seo"]').tap();
  const fits = await p.evaluate(() => { const r = document.querySelector('.rail-fly').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1; });
  expect(fits).toBe(true);
  await ctx.close();
});

test('plan picker explains plans that are not offered in the chosen currency', async () => {
  await page.goto('/plan'); await settle();
  const select = page.locator('select', { has: page.locator('option', { hasText: 'INR' }) }).first();
  test.skip((await select.count()) === 0, 'the catalog has no prices in this environment');
  const options = await select.locator('option').allInnerTexts();
  for (const c of options) {
    await select.selectOption(c);
    const text = await page.locator('main, .app-main').first().innerText();
    expect(text, c).toMatch(new RegExp(c === 'INR' ? '₹|Not offered in INR' : '[$€£]|Not offered in ' + c));
  }
});

test('public header fits common laptop widths in English and Hindi (it was 48px too wide at 1300px)', async ({ browser }) => {
  for (const locale of ['en', 'hi']) {
    for (const width of [1201, 1280, 1366, 1440]) {
      const ctx = await browser.newContext({ viewport: { width, height: 800 } });
      await ctx.addCookies([{ name: 'bv_locale', value: locale, url: process.env.RESEARCH_SITE_URL || 'http://localhost:3045' }]);
      const p = await ctx.newPage(); await p.goto('/pricing'); await p.waitForTimeout(1200);
      expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${locale} ${width}`).toBeLessThanOrEqual(1);
      await ctx.close();
    }
  }
});
