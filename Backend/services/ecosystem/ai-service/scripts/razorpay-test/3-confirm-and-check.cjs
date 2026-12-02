// Step C: run the AI platform's own billing code on the real test payment. Razorpay TEST mode only. Never prints a secret.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ai = 'D:/Company Data/Baalvion-media-publishing/Backend/services/ecosystem/ai-service';
const keys = JSON.parse(fs.readFileSync('D:/Company Data/Baalvion Industries Pvt Ltd/Credentials/Razorpay/razorpay-test-mode.json', 'utf8'));
Object.assign(process.env, {
  RAZORPAY_KEY_ID: keys.key_id, RAZORPAY_KEY_SECRET: keys.key_secret, RAZORPAY_WEBHOOK_SECRET: 'local-test-webhook-secret',
  DB_HOST: '127.0.0.1', DB_PORT: '5499', DB_NAME: 'ai_local', DB_USER: 'baalvion_app', DB_PASSWORD: 'local', DB_SCHEMA: 'ai', NODE_ENV: 'development',
  JWT_PUBLIC_KEY: fs.readFileSync('C:/Baalvion Media Agency/06_Tools/admin-local/state/jwt.pub', 'utf8'),
});
const razorpay = require(`${ai}/billing/razorpay`);
const service = require(`${ai}/billing/service`);
const db = require(`${ai}/db/pool`);
const order = JSON.parse(fs.readFileSync(path.join(__dirname, 'order.json'), 'utf8'));
const paid = JSON.parse(fs.readFileSync(path.join(__dirname, 'checkout-result.json'), 'utf8'));
const confirm = { orderId: paid.razorpay_order_id, paymentId: paid.razorpay_payment_id, signature: paid.razorpay_signature };

let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ' ' + extra : ''}`); };
const balance = async () => Number((await db.query('SELECT COALESCE(SUM(remaining),0) AS b FROM credit_buckets WHERE user_id = $1', [order.userId])).rows[0].b);
const refuses = async (fn) => { try { await fn(); return null; } catch (e) { return e; } };

(async () => {
  check('the checkout answered for our order', confirm.orderId === order.orderId);
  check('credits before payment', (await balance()) === 0, `(balance ${await balance()})`);

  // Forged or wrong confirmations are refused.
  const forged = await refuses(() => service.confirmPackCheckout({ userId: order.userId }, { ...confirm, signature: 'f'.repeat(64) }));
  check('a forged signature is refused', Boolean(forged) && /signature/i.test(forged.message));
  const stranger = await refuses(() => service.confirmPackCheckout({ userId: '00000000-0000-0000-0000-000000000000' }, confirm));
  check('another user cannot claim the payment', Boolean(stranger));
  check('nothing was credited by the refused attempts', (await balance()) === 0);

  // The real confirmation.
  const done = await service.confirmPackCheckout({ userId: order.userId }, confirm);
  check('the payment is confirmed as captured', done.status === 'captured', `(${done.status}, ${done.creditsGranted} credits)`);
  check('the 500 credits arrive', (await balance()) === 500, `(balance ${await balance()})`);
  const { rows: [p] } = await db.query('SELECT status, provider_payment_id, credits_granted FROM payments WHERE id = $1', [order.paymentId]);
  check('our payment record matches Razorpay', p.status === 'captured' && p.provider_payment_id === confirm.paymentId && p.credits_granted === 500);

  // Asking again (browser retry) never pays out twice.
  await service.confirmPackCheckout({ userId: order.userId }, confirm);
  check('confirming twice does not credit twice', (await balance()) === 500);

  // Razorpay's webhook for the same payment (arrives second): ignored; and its signature is checked.
  const entity = await razorpay.fetchPayment(confirm.paymentId);
  const event = { event: 'payment.captured', payload: { payment: { entity } } };
  const raw = JSON.stringify(event);
  const sign = (secret) => crypto.createHmac('sha256', secret).update(raw).digest('hex');
  check('a webhook with the right signature verifies', razorpay.verifyWebhook(raw, sign('local-test-webhook-secret')));
  check('a webhook with a wrong signature is refused', !razorpay.verifyWebhook(raw, sign('some-other-secret')));
  await service.handleWebhook(`evt_${Date.now()}`, event);
  check('the webhook for an already-paid order credits nothing more', (await balance()) === 500);

  // Refund through our admin refund (a real refund call to Razorpay test mode), which takes the credits back.
  const refund = await refuses(() => service.adminRefund(order.userId, order.paymentId, 29900, 'billing test'));
  if (refund) console.log('     refund not completed:', refund.code || '', refund.message);
  const after = (await db.query('SELECT status FROM payments WHERE id = $1', [order.paymentId])).rows[0].status;
  check('a full refund is recorded and the credits are taken back', !refund && after === 'refunded' && (await balance()) === 0, `(status ${after}, balance ${await balance()})`);

  console.log(failures ? `${failures} FAILURES` : 'ALL BILLING CHECKS PASSED (Razorpay test mode)');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.log('FAILED:', e.code || '', e.message); process.exit(1); });
