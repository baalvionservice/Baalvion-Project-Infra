const { test, expect } = require('@playwright/test');
const EMAIL = process.env.RESEARCH_TEST_EMAIL || 'creator@local.test';
const PASSWORD = process.env.RESEARCH_TEST_PASSWORD || 'demo-pass-123';

test.describe.configure({ mode: 'serial' });
let page; const problems = [];

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on('pageerror', (e) => problems.push(`pageerror ${page.url()}: ${e}`));
  await page.goto('/login');
  await page.fill('input[type=email]', EMAIL); await page.fill('input[type=password]', PASSWORD); await page.keyboard.press('Enter');
  await page.waitForURL(/dashboard|welcome/);
  if (/welcome/.test(page.url())) { await page.locator('.ob-later').click(); await page.waitForURL(/dashboard/); }
});
test.afterAll(async () => { await page.close(); });

const noOverflow = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
const visit = async (path, heading) => {
  await page.goto(path);
  await expect(page.locator('h1').first()).toContainText(heading);
  await expect(page.locator('.skeleton')).toHaveCount(0, { timeout: 20_000 });
  await noOverflow();
};

test('dashboard shows KPIs and the navigation', async () => {
  await visit('/dashboard', 'Dashboard');
  await expect(page.locator('.kpi').first()).toBeVisible();
  // The navigation groups pages into areas that open on demand, so only check it is there; each page is opened by its own address below.
  await expect(page.locator('nav.rail')).toBeVisible();
});

test('keyword tracking lists saved keywords and switches range', async () => {
  await visit('/tracking', 'Keyword tracking');
  await expect(page.locator('table.ktable tbody tr').first()).toBeVisible();
  await page.getByRole('button', { name: '30 days' }).click();
  await expect(page.getByRole('button', { name: '30 days' })).toHaveAttribute('aria-pressed', 'true');
});

test('topic gap lists terms from tracked channels', async () => {
  await visit('/gap', 'Topic gap');
  await expect(page.locator('table.ktable tbody tr').first()).toBeVisible();
});

test('compare channels opens a channel with an audit', async () => {
  await visit('/compare', 'Compare channels');
  await page.getByRole('button', { name: 'Open' }).first().click();
  await expect(page.getByRole('heading', { name: 'Audit' })).toBeVisible();
  await expect(page.getByText('Rule-based reading of public numbers')).toBeVisible();
});

test('video SEO check reacts as you type', async () => {
  await visit('/seo-check', 'Video SEO check');
  const result = page.locator('section[aria-live] h2');
  const before = await result.innerText();
  await page.locator('label:has-text("Target keyword") input').fill('street food');
  await page.locator('label:has-text("Title") input').fill('Best street food in London');
  await expect(result).not.toHaveText(before);
});

test('reports page offers templates and saved reports', async () => {
  await visit('/reports', 'My reports');
  await expect(page.getByRole('heading', { name: 'Start a report' })).toBeVisible();
});

test('other signed-in pages load without horizontal overflow', async () => {
  for (const [path, h] of [['/explore', 'video about'], ['/account', 'My keywords'], ['/channels', 'My channels'], ['/workspace', 'Plan'], ['/ai', 'Titles'], ['/protect', 'Check a video'], ['/business', 'business'], ['/plan', 'My plan'], ['/extension', 'browser']]) {
    await page.goto(path); await expect(page.locator('h1').first()).toContainText(h); await noOverflow();
  }
});

test('no uncaught page errors during the run', async () => { expect(problems).toEqual([]); });
