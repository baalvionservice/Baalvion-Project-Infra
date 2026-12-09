// Step B: pay the test order in Razorpay's real Checkout with a Razorpay TEST card. No real money. Writes the checkout result for step C.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require(require.resolve('@playwright/test', { paths: ['D:/Company Data/Baalvion-media-publishing'] }));

const here = __dirname;
const order = JSON.parse(fs.readFileSync(path.join(here, 'order.json'), 'utf8'));
const html = `<!doctype html><meta charset="utf-8"><title>Pay</title><body style="font-family:sans-serif"><h2>Test checkout</h2><button id="pay">Pay</button>
<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
<script>
  window.__result = null; window.__failed = null;
  document.getElementById('pay').onclick = () => {
    const r = new Razorpay({ key: ${JSON.stringify(order.keyId)}, order_id: ${JSON.stringify(order.orderId)}, amount: ${order.amountMinor}, currency: ${JSON.stringify(order.currency)},
      name: 'Baalvion AI (test)', description: ${JSON.stringify(order.description || 'Credits')}, prefill: { contact: '7041926385', email: 'test@example.com' },
      handler: (res) => { window.__result = res; }, modal: { ondismiss: () => { window.__failed = 'dismissed'; } } });
    r.on('payment.failed', (e) => { window.__failed = e.error && e.error.description; });
    r.open();
  };
</script>`;

(async () => {
  const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(html); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ channel: 'msedge', headless: false });
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  const shot = (n) => page.screenshot({ path: path.join(here, `pay-${n}.png`) }).catch(() => {});
  try {
    await page.goto(url);
    await page.click('#pay');
    const frame = page.frameLocator('iframe.razorpay-checkout-frame');
    await page.waitForTimeout(6000);
    await shot('1-open');
    // Choose the card method if the method list is showing.
    // Checkout may ask to confirm the contact details first.
    const contact = frame.getByText('Contact details');
    if (await contact.isVisible({ timeout: 4000 }).catch(() => false)) {
      const phone = frame.locator('input[type="tel"]').first();
      if (!(await phone.inputValue().catch(() => ''))) await phone.fill('7041926385');
      await frame.getByRole('button', { name: 'Continue', exact: true }).click();
      await page.waitForTimeout(2500);
    }
    // The method list is a set of buttons inside the checkout frame.
    await frame.locator('[data-value="card"], button:has-text("Cards"), [role="button"]:has-text("Cards")').first().click({ timeout: 15000 });
    await page.waitForTimeout(2000);
    await shot('2-card');
    await frame.locator('input[name="card.number"], #card_number').first().fill('4111 1111 1111 1111');
    await frame.locator('input[name="card.expiry"], #card_expiry').first().fill('12/30');
    await frame.locator('input[name="card.cvv"], #card_cvv').first().fill('123').catch(() => {});
    const name = frame.locator('input[name="card.name"], #card_name').first();
    if (await name.isVisible({ timeout: 1500 }).catch(() => false)) await name.fill('Test User');
    await shot('3-filled');
    // The bank simulator opens in its own window; wait for it before pressing Continue so it cannot be missed.
    const popupPromise = page.context().waitForEvent('page', { timeout: 30000 }).catch(() => null);
    await frame.getByRole('button', { name: 'Continue', exact: true }).click();
    const popup = await popupPromise;
    console.log('bank simulator window opened:', Boolean(popup));
    if (popup) {
      await popup.waitForLoadState('domcontentloaded').catch(() => {});
      await popup.waitForTimeout(2500);
      await popup.screenshot({ path: path.join(here, 'pay-4b-bank.png') }).catch(() => {});
      const success = popup.getByRole('button', { name: /^Success$/i }).first();
      await success.waitFor({ timeout: 20000 });
      await success.click();
    } else {
      await shot('4-no-popup');
    }
    await page.waitForFunction(() => window.__result || window.__failed, null, { timeout: 60000 });
    const result = await page.evaluate(() => ({ result: window.__result, failed: window.__failed }));
    await shot('5-done');
    if (!result.result) throw new Error('payment did not complete: ' + result.failed);
    fs.writeFileSync(path.join(here, 'checkout-result.json'), JSON.stringify(result.result));
    console.log('checkout finished: payment id received =', /^pay_/.test(result.result.razorpay_payment_id), '| signature received =', Boolean(result.result.razorpay_signature));
  } catch (e) {
    await shot('failed');
    console.log('FAILED:', e.message.split('\n')[0]);
    process.exitCode = 1;
  }
  await browser.close();
  server.close();
})();
