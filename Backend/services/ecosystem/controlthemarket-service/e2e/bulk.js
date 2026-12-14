'use strict';
// Deciding many social accounts and campaign applications at once.
// Needs `node scripts/local.mjs reset` then `node scripts/local.mjs --no-web` running.
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const AUTH = 'http://127.0.0.1:3101/v1/auth';
const API = 'http://127.0.0.1:3120/v1';
const local = path.join(__dirname, '../scripts/local.mjs');
let failures = 0;
let passed = 0;
const check = (label, ok, extra) => {
  if (ok) passed += 1; else failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${!ok && extra !== undefined ? ` :: ${JSON.stringify(extra)}` : ''}`);
};

async function call(url, { token, body, method } = {}) {
  const res = await fetch(url, {
    method: method || (body === undefined ? 'GET' : 'POST'),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, data: json?.data ?? json, code: json?.error?.code, raw: json };
}
const api = (user, p, body, method) => call(API + p, { token: user?.token, body, method });
const sql = (text) => execFileSync('docker', ['exec', '-i', 'ctm-local-pg', 'psql', '-U', 'postgres', '-d', 'ctm_local', '-At', '-v', 'ON_ERROR_STOP=1'], { input: text }).toString().trim();

const password = 'Str0ng-Passw0rd!9x';
const run = Date.now();
async function account(name) {
  const email = `${name}-${run}@example.com`;
  const r = await call(`${AUTH}/register`, { body: { email, password, fullName: `Test ${name}` } });
  if (!r.data?.accessToken) throw new Error(`sign up failed for ${name}: ${JSON.stringify(r.raw)}`);
  return { email, token: r.data.accessToken };
}

(async () => {
  const boss = await account('boss');
  execFileSync(process.execPath, [local, 'admin', boss.email]);
  boss.token = (await call(`${AUTH}/login`, { body: { email: boss.email, password } })).data.accessToken;

  const creators = [];
  for (const [i, name] of ['asha', 'bilal', 'chitra'].entries()) {
    const user = await account(name);
    const handle = `${name}${run % 1e8}`;
    await api(user, '/creator/me', { display_name: name, handle, email: user.email, country: 'IN', language: i ? 'Hindi' : 'Tamil', categories: ['Food'], adult: true, accept_terms: true }, 'PUT');
    const added = await api(user, '/creator/accounts', { platform: 'youtube', url: `https://youtube.com/@${handle}` });
    creators.push({ ...user, handle, accountId: added.data.id });
  }
  const [a, b, c] = creators;
  const ids = creators.map((x) => x.accountId);

  check('a creator cannot decide accounts', (await api(a, '/admin/accounts/bulk', { ids, status: 'verified' })).code === 'NOT_STAFF');
  check('an empty choice is refused', (await api(boss, '/admin/accounts/bulk', { ids: [], status: 'verified' })).status === 400);
  check('an unknown decision is refused', (await api(boss, '/admin/accounts/bulk', { ids, status: 'pending' })).status === 400);

  await api(boss, `/admin/accounts/${c.accountId}`, { status: 'rejected' });
  const done = await api(boss, '/admin/accounts/bulk', { ids, status: 'verified' });
  check('verifies the waiting accounts and reports the rest', done.data?.done === 2 && done.data.skipped === 1, done.raw);
  const listed = (await api(boss, '/admin/list/accounts')).data;
  const status = (id) => listed.find((x) => x.id === id).status;
  check('an earlier refusal is not overwritten', status(a.accountId) === 'verified' && status(b.accountId) === 'verified' && status(c.accountId) === 'rejected', listed);
  check('each creator is told', (await api(a, '/notifications')).data.some((n) => n.title === 'youtube account verified'));
  check('doing it again changes nothing', (await api(boss, '/admin/accounts/bulk', { ids, status: 'rejected' })).data.done === 0);

  // A running campaign, set up directly, for the creators to apply to.
  const brand = await account('brand');
  const company = (await api(brand, '/brand/me', { name: `Brand ${run}`, legal_name: 'Brand Private Limited', contact_email: brand.email }, 'PUT')).data.brand;
  await api(boss, `/admin/brands/${company.id}`, { status: 'verified' });
  const soon = (days) => new Date(Date.now() + days * 86_400_000).toISOString();
  const campaign = (await api(brand, '/brand/campaigns', {
    title: `Launch ${run}`, objective: 'Awareness for a test product', brief: 'Show the product being used in daily life.',
    platforms: ['youtube'], starts_at: soon(-2), ends_at: soon(20), requested_budget_paise: 50_000_000,
  })).data;
  sql(`UPDATE ctmarket.campaigns SET status='active' WHERE id=${Number(campaign.id)}`);
  for (const user of [a, b]) await api(user, `/creator/campaigns/${campaign.id}/apply`, { accept_campaign_terms: true });
  const mine = async () => (await api(boss, '/admin/list/applications')).data.filter((x) => x.campaign === `Launch ${run}`);
  const applications = (await mine()).map((x) => x.id);
  check('two applications are waiting', applications.length === 2, applications);

  const accepted = await api(boss, '/admin/applications/bulk', { ids: applications, status: 'accepted' });
  check('accepts them together', accepted.data?.done === 2 && accepted.data.skipped === 0, accepted.raw);
  check('both are accepted', (await mine()).every((x) => x.status === 'accepted'));
  check('each creator is told which campaign', (await api(b, '/notifications')).data.some((n) => n.title === 'Application accepted' && n.body === `Launch ${run}`));
  check('each decision is in the activity log', (await api(boss, '/admin/list/audit')).data.filter((l) => l.action === 'application.accepted').length >= 2);

  console.log(`\n${passed} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
