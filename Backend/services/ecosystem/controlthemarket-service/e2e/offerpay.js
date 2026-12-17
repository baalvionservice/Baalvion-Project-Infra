'use strict';
// Paying a direct offer by card, and a post the brand never answers. The payment provider is a local stand-in.
// Same stack settings as e2e/studio.js (RAZORPAY_* with RAZORPAY_API_BASE=http://127.0.0.1:3991).
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const http = require('node:http');
const path = require('node:path');

const AUTH = 'http://127.0.0.1:3101/v1/auth';
const API = 'http://127.0.0.1:3120/v1';
const local = path.join(__dirname, '../scripts/local.mjs');
let failures = 0; let passed = 0;
const check = (label, ok, extra) => {
  if (ok) passed += 1; else failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${!ok && extra !== undefined ? ` :: ${JSON.stringify(extra)}` : ''}`);
};
const stub = http.createServer((req, res) => {
  const chunks = []; req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const input = JSON.parse(Buffer.concat(chunks) || '{}');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(req.url === '/payment_links' ? { id: `plink_${input.reference_id}_${Date.now()}`, short_url: 'https://pay.example/offer', amount: input.amount } : {}));
  });
});
async function call(url, { token, body, method, raw, headers } = {}) {
  const res = await fetch(url, { method: method || (body === undefined && raw === undefined ? 'GET' : 'POST'),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
  const json = await res.json().catch(() => null);
  return { status: res.status, data: json?.data ?? json, code: json?.error?.code, raw: json };
}
const api = (u, p, body, method) => call(API + p, { token: u?.token, body, method });
const sql = (t) => execFileSync('docker', ['exec', '-i', 'ctm-local-pg', 'psql', '-U', 'postgres', '-d', 'ctm_local', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: t }).toString().trim();
const password = 'Str0ng-Passw0rd!9x'; const run = Date.now();
const userId = (u) => JSON.parse(Buffer.from(u.token.split('.')[1], 'base64url')).sub;
async function account(name) {
  const email = `${name}-${run}@example.com`;
  const r = await call(`${AUTH}/register`, { body: { email, password, fullName: name } });
  if (!r.data?.accessToken) throw new Error(`sign up failed ${JSON.stringify(r.raw)}`);
  return { email, token: r.data.accessToken };
}
const hook = (event, secret = 'hook') => { const raw = JSON.stringify(event); return call(`${API}/public/payments/webhook`, { raw, headers: { 'x-razorpay-signature': crypto.createHmac('sha256', secret).update(raw).digest('hex') } }); };

(async () => {
  await new Promise((r) => stub.listen(3991, '127.0.0.1', r));
  const boss = await account('op-boss'); execFileSync(process.execPath, [local, 'admin', boss.email]);
  boss.token = (await call(`${AUTH}/login`, { body: { email: boss.email, password } })).data.accessToken;
  const brand = await account('op-brand'); const creator = await account('op-creator');
  const handle = `opa${run % 1e8}`;
  await api(creator, '/creator/me', { display_name: 'opa', handle, email: creator.email, country: 'IN', language: 'Hindi', categories: ['Food'], adult: true, accept_terms: true }, 'PUT');
  const acct = (await api(creator, '/creator/accounts', { platform: 'youtube', url: `https://www.youtube.com/@${handle}` })).data;
  await api(boss, `/admin/accounts/${acct.id}`, { status: 'verified' });
  await api(creator, '/creator/offers/profile', { open: true, bio: 'x' }, 'PUT');
  const company = (await api(brand, '/brand/me', { name: 'Pay Brand', legal_name: 'Pay Brand Pvt Ltd', contact_email: brand.email }, 'PUT')).data.brand;
  await api(boss, `/admin/brands/${company.id}`, { status: 'verified' });
  const offer = { handle, title: `Card offer ${run}`, brief: 'Show the product and say why you like it.', platform: 'youtube', deliverable: 'One video', deadline: new Date(Date.now() + 10 * 864e5).toISOString(), fee_paise: 1_000_000 };
  const id = (await api(brand, '/brand/offers', offer)).data.id;

  check('a card payment cannot start before the creator accepts', (await api(brand, `/brand/offers/${id}/pay`, {})).code === 'STATE');
  await api(creator, `/creator/offers/${id}/respond`, { action: 'accept' });
  check('card payment is on', (await api(null, '/public/plans')).data.card_payments === true);
  check('only the owner can pay', (await api(creator, `/brand/offers/${id}/pay`, {})).status >= 400);
  const link = await api(brand, `/brand/offers/${id}/pay`, {});
  check('paying gives the provider page', link.status === 201 && link.data.url === 'https://pay.example/offer', link.raw);
  const linkId = sql(`SELECT provider_link_id FROM ctmarket.orders WHERE offer_id=${id}`);
  check('the order is for the full amount the brand owes', sql(`SELECT amount_minor FROM ctmarket.orders WHERE offer_id=${id}`) === '1150000');
  const paid = (amount) => ({ event: 'payment_link.paid', payload: { payment_link: { entity: { id: linkId, amount_paid: amount, currency: 'INR' } }, payment: { entity: { id: `pay_${run}` } } } });
  check('a forged payment message is refused', (await hook(paid(1_150_000), 'wrong')).status === 401);
  check('a short payment is refused', (await hook(paid(1000))).code === 'AMOUNT');
  check('the offer is still unpaid', (await api(brand, `/brand/offers/${id}`)).data.status === 'accepted');
  check('the real payment message is accepted', (await hook(paid(1_150_000))).status === 200);
  const o = (await api(boss, `/admin/offers/${id}`)).data;
  check('the offer is paid and the creator can start', o.status === 'paid' && o.payments.length === 1 && o.payments[0].method === 'gateway' && o.payments[0].amount_paise === 1_150_000, o);
  await hook(paid(1_150_000));
  check('the same payment is never counted twice', (await api(boss, `/admin/offers/${id}`)).data.payments.length === 1);
  check('at most one invoice for the payment', Number(sql(`SELECT count(*) FROM ctmarket.invoices WHERE brand_id=${company.id}`)) <= 1);
  check('the creator was told to start', (await api(creator, '/notifications')).data.some((n) => n.title.includes('has paid')));
  check('finance cannot record it again by hand', (await api(boss, `/admin/offers/${id}/payment`, { amount_paise: 1_150_000, method: 'bank', reference: `X-${run}` })).code === 'STATE');

  // A brand that never answers
  await api(creator, `/creator/offers/${id}/deliver`, { url: 'https://youtu.be/cardVideo01' });
  check('the post waits for the brand', (await api(brand, `/brand/offers/${id}`)).data.status === 'delivered');
  sql(`UPDATE ctmarket.offers SET delivered_at = now() - interval '6 days' WHERE id=${id}`);
  let status = 'delivered';
  for (let i = 0; i < 80 && status === 'delivered'; i += 1) { await new Promise((r) => setTimeout(r, 1000)); status = (await api(brand, `/brand/offers/${id}`)).data.status; }
  check('five quiet days approve the post', status === 'approved', status);
  check('the creator is told', (await api(creator, '/notifications')).data.some((n) => n.title === 'Your post was approved'));
  check('the history says it was automatic', (await api(creator, `/creator/offers/${id}`)).data.events.some((e) => e.kind === 'auto_approved'));
  check('payout can then be prepared', (await api(boss, `/admin/creators/${userId(creator)}`, { kyc_status: 'verified' })).status < 500 && (await api(boss, `/admin/offers/${id}/payout`, {})).status === 201);

  console.log(`\n${passed} passed, ${failures} failed`);
  stub.close(); process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
