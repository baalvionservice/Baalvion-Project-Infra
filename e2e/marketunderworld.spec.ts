import { test, expect } from '@playwright/test';

/**
 * Smoke tests for marketunderworld.com / Baalvion Insiders (Vite SPA, dev port 8082).
 * Start it first: `pnpm --filter marketunderworld.com dev`.
 *
 * Backend-free: checks the SPA boots, public routes render, the auth form is present
 * and unknown routes hit NotFound. Login/signup against the gateway needs the
 * backend stack, so it is not covered here.
 */
test.use({ baseURL: process.env.MU_BASE_URL ?? 'http://localhost:8082' });

const PUBLIC_ROUTES = ['/', '/auth', '/directory', '/guides', '/investors', '/founders', '/elite', '/apply',
  '/protocol'];

test('homepage loads with the Baalvion Insiders title', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Baalvion Insiders/i);
});

for (const path of PUBLIC_ROUTES) {
  test(`${path} renders without a runtime error`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(path);
    await expect(page.locator('#root')).not.toBeEmpty();
    expect(errors, `uncaught errors on ${path}`).toEqual([]);
  });
}

test('auth page has an email and password field', async ({ page }) => {
  await page.goto('/auth');
  await expect(page.locator('input[type="email"]').first()).toBeVisible();
  await expect(page.locator('input[type="password"]').first()).toBeVisible();
});

test('protected route does not show its content to a signed-out visitor', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page).not.toHaveURL(/\/dashboard$/);
});

test('unknown route shows NotFound', async ({ page }) => {
  await page.goto('/this-page-does-not-exist-xyz');
  await expect(page.locator('body')).toContainText(/404|not found/i);
});
