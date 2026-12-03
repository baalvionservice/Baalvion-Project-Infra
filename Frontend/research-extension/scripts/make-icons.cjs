// Draws the extension's PNG icons (the stores require PNG, not SVG). Run once: node scripts/make-icons.cjs
const path = require('path');
const { chromium } = require(require.resolve('@playwright/test', { paths: ['D:/Company Data/Baalvion-media-publishing'] }));
const svg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7a5cff"/><stop offset="1" stop-color="#4a2fe0"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#g)"/><path d="M19 47V27M32 47V17M45 47V33" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none"/></svg>`;
(async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  const page = await browser.newPage();
  for (const size of [16, 48, 128]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<body style="margin:0;background:transparent">${svg(size)}</body>`);
    await page.screenshot({ path: path.join(__dirname, '..', 'icons', `${size}.png`), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  }
  await browser.close();
  console.log('icons written');
})();
