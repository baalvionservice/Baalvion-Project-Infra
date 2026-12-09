// UI smoke tests for the signed-in research pages. They run against a RUNNING site (default http://localhost:3045) that is wired to the local demo
// stack (stand-in sign-in with creator@local.test / demo-pass-123). Nothing here talks to production. Run: pnpm test:ui
const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: __dirname,
  testMatch: '*.spec.cjs',
  workers: 1,
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: process.env.RESEARCH_SITE_URL || 'http://localhost:3045', channel: process.env.PW_CHANNEL || 'chrome', acceptDownloads: true },
});
