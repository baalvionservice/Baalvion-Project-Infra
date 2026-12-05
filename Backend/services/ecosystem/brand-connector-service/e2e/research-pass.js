// One-time PayU / Cashfree payments for a month or a year, against a STAND-IN payment service (nothing here reaches a gateway). Start the
// service with: RESEARCH_PASS_PROVIDERS=payu,cashfree RESEARCH_PAYMENT_SERVICE_URL=http://127.0.0.1:3998 INTERNAL_SERVICE_SECRET=local-only
// RESEARCH_PAYU_URL=https://test.payu.in/_payment RESEARCH_SITE_URL=http://site.test RAZORPAY_KEY_ID=rzp_test_x RAZORPAY_KEY_SECRET=secret
// RAZORPAY_WEBHOOK_SECRET=whsec RAZORPAY_API_BASE=http://127.0.0.1:3997
const http = require('http');
const { token, call, expect, check, done } = require('./lib');

const charges = new Map();
const asked = [];
let n = 0;
let mockKeys = false;
const payments = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const url = new URL(req.url, 'http://x');
    const send = (code, data) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
    if (req.headers['x-internal-secret'] !== 'local-only') return send(401, {});
    if (url.searchParams.get('site') !== 'research') return send(422, {});
    if (req.method === 'POST' && url.pathname === '/v1/gateway/payments') {
      const b = JSON.parse(body);
      asked.push({ ...b, idem: req.headers['idempotency-key'] });
      n += 1;
      const id = `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
      const ref = b.provider === 'payu' ? `txn_${mockKeys ? 'mock_' : ''}${n}` : `cfo_${mockKeys ? 'mock_' : ''}${n}`;
      charges.set(id, { id, provider: b.provider, providerRef: ref, status: 'CREATED', amount: b.amount, currency: b.currency, orderRef: b.orderRef });
      const clientParams = b.provider === 'payu'
        ? { key: 'merchant', txnid: ref, amount: (b.amount / 100).toFixed(2), productinfo: b.orderRef, firstname: b.customer.firstname, email: b.customer.email, hash: 'h'.repeat(128) }
        : { paymentSessionId: `session_${n}`, orderId: ref, mode: 'sandbox' };
      return send(201, { ...charges.get(id), clientParams });
    }
    const m = url.pathname.match(/^\/v1\/gateway\/payments\/([\w-]+)$/);
    if (m && charges.has(m[1])) return send(200, charges.get(m[1]));
    return send(404, {});
  });
});
const razorpay = http.createServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(req.url === '/plans' ? { id: `plan_${++n}` } : { id: `sub_${++n}`, short_url: 'https://rzp.io/i/x' })); }); });

(async () => {
  await Promise.all([[payments, 3998], [razorpay, 3997]].map(([s, p]) => new Promise((ok) => s.listen(p, '127.0.0.1', ok))));
  const db = require('../models');
  await db.MediaResearchSetting.upsert({ key: 'trial_days', value: 0 });
  const base = '/media/me/research';
  const boss = token('boss', ['super_admin']);
  for (const [plan_id, interval, amount_minor] of [['starter', 'month', 19900], ['creator', 'month', 49900], ['creator', 'year', 399900]]) expect(`price ${plan_id} ${interval}`, await call(boss, 'POST', '/media/staff/research/billing/prices', { plan_id, interval, currency: 'INR', amount_minor }), 201);

  const offers = expect('offers', await call(null, 'GET', '/media/public/research/plans'), 200);
  check('the site is told which gateways take one-time payments', offers.pass_providers.join() === 'payu,cashfree');

  const asha = token('asha'); const bala = token('bala'); const carl = token('carl', ['member'], { email_verified: false });
  const buy = (who, extra = {}) => call(who, 'POST', `${base}/billing/pass/checkout`, { plan: 'creator', interval: 'month', provider: 'payu', name: 'Asha Rao', email: 'asha@example.test', phone: '9876543210', ...extra });
  const plan = async (who) => (await call(who, 'GET', `${base}/plan`)).data;

  expect('no sign-in', await buy(null), 401);
  expect('unverified cannot pay', await buy(carl), 403);
  expect('a gateway we do not offer', await buy(asha, { provider: 'stripe' }), 400);
  expect('a bad phone number', await buy(asha, { phone: '12345' }), 400);
  expect('markup in a name', await buy(asha, { name: '<script>' }), 400);
  expect('the browser cannot name its own price', await buy(asha, { amount_minor: 1 }), 400);
  expect('a period with no rupee price', await buy(asha, { plan: 'starter', interval: 'year' }), 503);
  check('none of those reached the payment service', asked.length === 0);

  const first = expect('PayU checkout', await buy(asha), 200);
  const sent = asked.at(-1);
  check('the price comes from our catalog, in paise, with our own order reference', sent.amount === 49900 && sent.currency === 'INR' && sent.orderRef === `research-pass-${first.order}` && sent.idem === sent.orderRef);
  check('the browser gets the PayU form with our return address', first.payu.action === 'https://test.payu.in/_payment' && first.payu.fields.amount === '499.00' && first.payu.fields.phone === '9876543210' && first.payu.fields.surl === `http://site.test/pay/return?order=${first.order}` && first.payu.fields.furl === first.payu.fields.surl);
  check('coming back changes nothing while the charge is unpaid', (await call(asha, 'GET', `${base}/billing/pass/${first.order}`)).data.status === 'created' && (await plan(asha)).plan === 'free');
  expect('someone else cannot look at the order', await call(bala, 'GET', `${base}/billing/pass/${first.order}`), 404);

  const row = await db.MediaResearchPassOrder.findByPk(first.order);
  const charge = charges.get(row.gateway_id);
  Object.assign(charge, { status: 'CAPTURED', amount: 100 });
  check('a captured charge for another amount gives nothing', (await call(asha, 'GET', `${base}/billing/pass/${first.order}`)).data.status === 'created' && (await plan(asha)).plan === 'free');
  Object.assign(charge, { amount: 49900, orderRef: 'research-pass-999' });
  check('nor does a charge for another order', (await call(asha, 'GET', `${base}/billing/pass/${first.order}`)).data.status === 'created');
  charge.orderRef = `research-pass-${first.order}`;
  const both = await Promise.all([1, 2, 3, 4].map(() => call(asha, 'GET', `${base}/billing/pass/${first.order}`)));
  check('the right charge gives the plan', both.every((r) => r.data.status === 'paid'));
  const after = await plan(asha);
  const days = (new Date(after.period_end) - Date.now()) / 86_400_000;
  check('for one month, once, even when checked four times at once', after.plan === 'creator' && days > 27 && days < 32 && (await db.MediaResearchSubPayment.count({ where: { user_id: 'asha' } })) === 1);
  check('and it is shown as paid once, not as a renewing subscription', after.billing.once === true && after.billing.cancelling === false && after.billing.provider === 'payu');
  expect('there is nothing to cancel', await call(asha, 'POST', `${base}/billing/cancel`, {}), 404);
  expect('no renewing subscription on top', await call(asha, 'POST', `${base}/billing/checkout`, { plan: 'creator', interval: 'month', currency: 'INR' }), 409);
  expect('another plan has to wait', await buy(asha, { plan: 'starter' }), 409);

  const again = expect('paying again, with Cashfree, for a year', await buy(asha, { provider: 'cashfree', interval: 'year' }), 200);
  check('the browser gets the Cashfree session', again.cashfree.session.startsWith('session_') && again.cashfree.mode === 'sandbox' && /\/v1\/gateway\/webhooks\/cashfree\?site=research$/.test(asked.at(-1).metadata.notifyUrl));
  charges.get((await db.MediaResearchPassOrder.findByPk(again.order)).gateway_id).status = 'CAPTURED';
  // Nobody comes back to the site: the periodic check finds it.
  check('a payment whose buyer closed the tab is still applied', (await require('../controller/mediaResearchPassController').recheck()) === 1);
  check('and its order says paid', (await db.MediaResearchPassOrder.findByPk(again.order)).status === 'paid');
  const longer = await plan(asha);
  const total = (new Date(longer.period_end) - Date.now()) / 86_400_000;
  check('the year is added to the month that was left', total > 390 && total < 398, String(total));

  const declined = expect('a payment that is declined', await buy(bala, { name: 'Bala', email: 'bala@example.test' }), 200);
  const dRow = await db.MediaResearchPassOrder.findByPk(declined.order);
  charges.get(dRow.gateway_id).status = 'FAILED';
  check('is reported and gives nothing', (await call(bala, 'GET', `${base}/billing/pass/${declined.order}`)).data.status === 'failed' && (await plan(bala)).plan === 'free');
  charges.get(dRow.gateway_id).status = 'CAPTURED';
  check('a second try on the gateway page that succeeds is honoured', (await call(bala, 'GET', `${base}/billing/pass/${declined.order}`)).data.status === 'paid' && (await plan(bala)).plan === 'creator');

  // Money that arrives while a renewing subscription runs is kept for staff, never applied over it or dropped.
  const dev = token('dev');
  const late = expect('an order', await buy(dev), 200);
  await db.MediaResearchSubscription.upsert({ user_id: 'dev', plan: 'starter', status: 'active', provider: 'razorpay', provider_ref: 'sub_dev', current_period_end: new Date(Date.now() + 86_400_000 * 20) });
  charges.get((await db.MediaResearchPassOrder.findByPk(late.order)).gateway_id).status = 'CAPTURED';
  check('goes to review', (await call(dev, 'GET', `${base}/billing/pass/${late.order}`)).data.status === 'review' && (await plan(dev)).plan === 'starter' && (await db.MediaResearchSubPayment.count({ where: { user_id: 'dev' } })) === 1);
  expect('and a new one-time order is refused', await buy(dev), 409);

  mockKeys = true;
  const fake = await buy(token('esha'), { provider: 'cashfree' });
  check('keys that are not live never send anyone to pay', fake.status === 503 && /not been charged/.test(fake.error.message));
  mockKeys = false;
  const fay = token('fay');
  for (let i = 0; i < 6; i += 1) await buy(fay);
  expect('endless attempts are stopped', await buy(fay), 429);

  const mine = expect('export', await call(asha, 'GET', `${base}/export`), 200);
  check('my data includes my one-time payments', mine.one_time_payments.length === 2);
  const subs = expect('staff subscriptions', await call(boss, 'GET', '/media/staff/research/billing/subscriptions'), 200);
  check('staff see one-time payers with the gateway', subs.some((s) => s.user_id === 'asha' && s.provider === 'cashfree'));

  payments.close(); razorpay.close();
  await db.sequelize.close();
  done();
})();
