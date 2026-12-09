// Step A: use the AI platform's own billing code with the Razorpay TEST keys: check the keys, open a real test order for a credit pack.
// Never prints a secret. Writes only public checkout details (key id, order id, amount) for the browser step.
const fs = require('fs');
const path = require('path');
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

(async () => {
  console.log('mode:', razorpay.keyId().startsWith('rzp_test_') ? 'TEST (no real money)' : 'NOT TEST: stopping');
  if (!razorpay.keyId().startsWith('rzp_test_')) process.exit(1);

  // 1. Do Razorpay accept the keys? (reads one record, changes nothing)
  try { await razorpay.ping(); console.log('1. Razorpay accepts the test keys: yes'); }
  catch (e) { console.log('1. Razorpay accepts the test keys: NO ->', e.status, e.code, e.message); process.exit(1); }

  // 2. A test customer, then a real order through our own checkout code.
  const { rows: [user] } = await db.query("INSERT INTO users (platform_subject, status, display_name) VALUES ($1, 'ACTIVE', 'Billing test') RETURNING id", [`billing-test-${Date.now()}`]);
  const order = await service.startPackCheckout({ userId: user.id }, 'pack_500');
  console.log('2. order created at Razorpay:', order.orderId.startsWith('order_'), '| amount (paise):', order.amountMinor, order.currency);
  fs.writeFileSync(path.join(__dirname, 'order.json'), JSON.stringify({ userId: user.id, paymentId: order.paymentId, keyId: order.keyId, orderId: order.orderId, amountMinor: order.amountMinor, currency: order.currency, description: order.description }));
  const { rows: [p] } = await db.query('SELECT status, provider_order_id FROM payments WHERE id = $1', [order.paymentId]);
  console.log('   our payment record:', p.status, '| linked to the order:', p.provider_order_id === order.orderId);
  await db.pool.end?.();
  process.exit(0);
})().catch((e) => { console.log('FAILED:', e.code || '', e.message); process.exit(1); });
