import { test, expect } from '@playwright/test';

/**
 * Smoke tests for community.marketunderworld.com (Next.js, dev port 9004).
 * Start it first: `pnpm --filter community.marketunderworld.com dev`.
 *
 * These run WITHOUT any backend. They only prove each page renders instead of
 * crashing (500), so a broken build or missing module fails loudly. Data-driven
 * behaviour needs the backend stack and belongs in a separate journey.
 */
test.use({ baseURL: process.env.COMMUNITY_BASE_URL ?? 'http://localhost:9004' });

const PUBLIC_PAGES = ['/', '/forum', '/marketplace', '/gift-cards', '/clubs', '/calendar',
  '/locals', '/education', '/services', '/about', '/contact', '/people', '/founders'];

for (const path of PUBLIC_PAGES) {
  test(`${path} renders without a server error`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status(), `${path} status`).toBeLessThan(500);
    await expect(page.locator('body')).not.toContainText(/Application error|Internal Server Error/i);
    await expect(page.locator('body')).not.toBeEmpty();
  });
}

test('/forums redirects to /forum', async ({ page }) => {
  await page.goto('/forums');
  await expect(page).toHaveURL(/\/forum$/);
});

const SECTION_REDIRECTS: Array<[string, RegExp]> = [
  ['/seller', /\/seller-dashboard/], ['/nightlife', /\/nightlife\/join/], ['/classroom', /\/education/],
  ['/creator', /\/shop\/investments/], ['/investor', /\/shop\/investments/],
  ['/escrow', /\/escrow\/my-trades/], ['/settings', /\/settings\/notifications/],
];

for (const [from, to] of SECTION_REDIRECTS) {
  test(`${from} index redirects instead of 404`, async ({ page }) => {
    await page.goto(from);
    await expect(page).toHaveURL(to);
    const landed = await page.request.get(page.url());
    expect(landed.status(), `${from} destination`).toBeLessThan(400);
  });
}

test('unknown route shows the not-found page', async ({ page }) => {
  const res = await page.goto('/this-page-does-not-exist-xyz');
  expect(res?.status()).toBe(404);
});

test('forum shows an empty state, not a crash, when the backend is unreachable', async ({ page }) => {
  await page.goto('/forum');
  await expect(page.locator('body')).not.toContainText(/Application error/i);
});
