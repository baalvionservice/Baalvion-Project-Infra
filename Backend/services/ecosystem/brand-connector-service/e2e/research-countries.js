// Countries: rupee prices only for India, countries noted for signed-in people, the staff report, and erasing it. A STAND-IN Razorpay is
// started here. Start the service with the RAZORPAY_* settings of research-billing.js and RESEARCH_GEOIP_FILE=<a writable path>; this suite
// writes a tiny country list there before the service first needs it. Fresh database.
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');
const { token, call, expect, check, done } = require('./lib');

fs.writeFileSync(process.env.RESEARCH_GEOIP_FILE, '8.8.8.0,8.8.8.255,US\n49.32.0.0,49.63.255.255,IN\n2401:4900::,2401:4900:ffff:ffff:ffff:ffff:ffff:ffff,IN\n');
const IN = { 'x-forwarded-for': '49.36.1.2' };
const US = { 'x-forwarded-for': '8.8.8.8' };
const BASE = process.env.BASE;
const sent = [];
let n = 0;
const fake = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    sent.push({ path: req.url, body: body ? JSON.parse(body) : null });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (req.url === '/plans') return res.end(JSON.stringify({ id: `plan_${++n}` }));
    return res.end(JSON.stringify({ id: `sub_${++n}`, short_url: `https://rzp.io/i/${n}` }));
  });
});
const hook = async (event, id) => {
  const raw = JSON.stringify(event);
  const r = await fetch(`${BASE}/media/public/research/billing/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': crypto.createHmac('sha256', 'whsec').update(raw).digest('hex'), 'x-razorpay-event-id': id }, body: raw });
  return r.status;
};
const charged = (sub, planId, userId, paymentId, amount, currency, international) => ({ event: 'subscription.charged', payload: {
  subscription: { entity: { id: sub, plan_id: planId, status: 'active', current_end: Math.floor(Date.now() / 1000) + 2592000, notes: { user_id: userId } } },
  payment: { entity: { id: paymentId, amount, currency, international, created_at: Math.floor(Date.now() / 1000) } } } });

(async () => {
  await new Promise((ok) => fake.listen(3997, '127.0.0.1', ok));
  const db = require('../models');
  const boss = token('boss', ['super_admin']);
  expect('add staff', await call(boss, 'POST', '/staff', { user_id: 'pm1', display_name: 'Manager', role: 'creator_manager' }), 201);
  const manager = token('pm1'); const asha = token('asha'); const sam = token('sam'); const vik = token('vik');
  const me = '/media/me/research'; const st = '/media/staff/research'; const pub = '/media/public/research';
  expect('no free trial interferes', await call(manager, 'POST', `${st}/settings`, { trial_days: 0 }), 200);
  const price = async (currency, amount_minor, plan_id = 'creator') => expect(`price ${plan_id} ${currency}`, await call(manager, 'POST', `${st}/billing/prices`, { plan_id, interval: 'month', currency, amount_minor }), 201);
  const inr = await price('INR', 49900);
  const usd = await price('USD', 1200);
  await price('INR', 19900, 'starter');

  const reg = async (headers) => expect('region', await call(null, 'GET', `${pub}/region`, undefined, headers), 200);
  let r = await reg(US);
  check('an American is told rupees are closed', r.country === 'US' && r.closed.join() === 'INR');
  r = await reg(IN);
  check('an Indian has nothing closed', r.country === 'IN' && r.closed.length === 0);
  r = await reg({ 'x-forwarded-for': '2401:4900::9' });
  check('IPv6 works', r.country === 'IN');
  r = await reg({});
  check('unknown country closes nothing', r.country === null && r.closed.length === 0);
  r = await reg({ 'x-forwarded-for': '49.36.1.2, 8.8.8.8, 172.18.0.2' });
  check('a claimed address left of the real one is ignored', r.country === 'US');

  const buy = (who, body, headers) => call(who, 'POST', `${me}/billing/checkout`, { interval: 'month', ...body }, headers);
  const no = await buy(sam, { plan: 'creator', currency: 'INR' }, US);
  expect('rupees refused outside India', no, 400);
  check('with a clear reason', no.error?.code === 'CURRENCY_NOT_AVAILABLE' && /INR/.test(no.error.message));
  expect('refused when it is the only price too', await buy(sam, { plan: 'starter' }, US), 400);
  check('and nothing was sent to the payment service', !sent.some((s) => s.path === '/subscriptions'));
  const a = expect('no currency named outside India means dollars', await buy(sam, { plan: 'creator' }, US), 200);
  check('the dollar provider plan was used', sent.filter((s) => s.path === '/subscriptions').pop().body.plan_id === usd.provider_plan_id);
  const b = expect('Indians pay in rupees', await buy(asha, { plan: 'creator', currency: 'INR' }, IN), 200);
  const c = expect('unknown country may use rupees', await buy(vik, { plan: 'creator', currency: 'INR' }), 200);

  expect('American charge', { status: await hook(charged(a.subscription, usd.provider_plan_id, 'sam', 'pay_us', 1200, 'USD', true), 'e1') }, 200);
  expect('Indian charge', { status: await hook(charged(b.subscription, inr.provider_plan_id, 'asha', 'pay_in', 49900, 'INR', false), 'e2') }, 200);
  expect('rupee charge on a foreign card', { status: await hook(charged(c.subscription, inr.provider_plan_id, 'vik', 'pay_odd', 49900, 'INR', true), 'e3') }, 200);

  expect('seen again, signed in', await call(asha, 'GET', `${me}/plan`, undefined, IN), 200);
  expect('seen again from the US', await call(sam, 'GET', `${me}/plan`, undefined, US), 200);
  await db.MediaResearchAccess.create({ user_id: 'gina', country: 'GB', status: 'waiting', submitted_at: new Date() });

  expect('a member cannot read the report', await call(asha, 'GET', `${st}/billing/countries`), 403);
  expect('a silly period', await call(manager, 'GET', `${st}/billing/countries?days=9999`), 400);
  const rep = expect('report', await call(manager, 'GET', `${st}/billing/countries?days=30`), 200);
  const row = (code) => rep.countries.find((x) => x.country === code);
  check('lookup is reported ready', rep.lookup_ready === true);
  check('India: one person, paying, rupees', row('IN')?.people === 1 && row('IN').paying === 1 && row('IN').revenue.length === 1 && row('IN').revenue[0].currency === 'INR' && row('IN').revenue[0].minor === 49900);
  check('US: one person, paying, dollars', row('US')?.people === 1 && row('US').paying === 1 && row('US').revenue[0].currency === 'USD' && row('US').revenue[0].minor === 1200);
  check('a waiting-list application counts for its country', row('GB')?.applications === 1 && row('GB').people === 0);
  check('money from an unknown country is shown, not dropped', row(null)?.paying === 1 && row(null).revenue[0].minor === 49900);
  check('only the home-currency payment on a foreign card is listed', rep.foreign_cards.length === 1 && rep.foreign_cards[0].provider_payment_id === 'pay_odd');

  const stored = await db.MediaResearchUserRegion.findAll({ raw: true });
  check('only a country and dates are kept', stored.length === 2 && Object.keys(stored[0]).sort().join() === 'country,first_seen_at,last_seen_at,user_id');
  const mine = expect('export', await call(asha, 'GET', `${me}/export`, undefined, IN), 200);
  check('the export shows the country', mine.country_seen?.country === 'IN');
  expect('erase', await call(asha, 'POST', `${me}/erase`, {}, IN), 200);
  check('erasing removes it', (await db.MediaResearchUserRegion.findByPk('asha')) === null);

  await db.sequelize.close();
  fake.close();
  done();
})().catch((e) => { console.log(e); process.exit(1); });
