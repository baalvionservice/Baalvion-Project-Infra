'use strict';
// The admin pages about people: one creator, one company, downloads, staff and personal data.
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
const signIn = async (email) => (await call(`${AUTH}/login`, { body: { email, password } })).data.accessToken;
async function account(name) {
  const email = `${name}-${run}@example.com`;
  const r = await call(`${AUTH}/register`, { body: { email, password, fullName: `Test ${name}` } });
  if (!r.data?.accessToken) throw new Error(`sign up failed for ${name}: ${JSON.stringify(r.raw)}`);
  return { email, token: r.data.accessToken };
}
const verified = async (user) => {
  sql(`UPDATE auth.users SET email_verified_at=now() WHERE email='${user.email}'`);
  user.token = await signIn(user.email);
};

(async () => {
  const boss = await account('boss');
  execFileSync(process.execPath, [local, 'admin', boss.email]);
  boss.token = await signIn(boss.email);
  const [creator, brand, helper, stranger] = [await account('creator'), await account('brand'), await account('helper'), await account('stranger')];

  await api(creator, '/creator/me', { display_name: 'Riya Sharma', handle: `riya${run % 1e8}`, email: creator.email, phone: '+91 90000 00000', country: 'IN', language: 'Hindi', categories: ['Beauty'], adult: true, accept_terms: true }, 'PUT');
  await api(creator, '/creator/accounts', { platform: 'youtube', url: `https://www.youtube.com/@riya${run}` });
  await api(creator, '/creator/payout-details', { legal_name: 'Riya Sharma', method: 'upi', upi_id: 'riya@okbank' }, 'PUT');
  await api(brand, '/brand/me', { name: `Brand ${run}`, legal_name: 'Brand Private Limited', contact_email: brand.email }, 'PUT');
  await call(`${API}/public/enquiries`, { body: { name: 'Riya', email: creator.email, topic: 'privacy', message: 'Please delete my data when you can.' } });

  const creators = (await api(boss, '/admin/list/creators')).data;
  const me = creators.find((c) => c.email === creator.email);
  const page = (await api(boss, `/admin/creators/${me.user_id}`)).data;
  check('one creator: details, social account and money together', page.creator.handle === me.handle && page.accounts.length === 1 && page.money.unpaid_paise === 0, page);
  check('one creator: the payout account is only shown shortened', !JSON.stringify(page).includes('riya@okbank'));
  const brandRow = (await api(boss, '/admin/list/brands')).data.find((b) => b.contact_email === brand.email);
  const company = (await api(boss, `/admin/brands/${brandRow.id}`)).data;
  check('one company: details and credits', company.brand.legal_name === 'Brand Private Limited' && company.credits.balance === 0, company);
  check('a company can be refused', (await api(boss, `/admin/brands/${brandRow.id}`, { status: 'rejected' })).status === 200);
  check('a creator cannot read these pages', (await api(creator, `/admin/creators/${me.user_id}`)).code === 'NOT_STAFF');

  // Staff by email
  check('invites a staff member by email', (await api(boss, '/admin/staff-invites', { email: helper.email.toUpperCase(), name: 'Helper', role: 'moderator' })).status === 201);
  check('an unverified address does not get access', (await api(helper, '/admin/me')).code === 'NOT_STAFF');
  await verified(helper);
  await verified(stranger);
  check('another verified person does not get access', (await api(stranger, '/admin/me')).code === 'NOT_STAFF');
  const joined = await api(helper, '/admin/me');
  check('the invited person gets the role after verifying', joined.data?.role === 'moderator', joined.raw);
  check('the invitation is used up', !(await api(boss, '/admin/staff-invites')).data.some((i) => i.email === helper.email));
  check('a moderator cannot see money on a creator', (await api(helper, `/admin/creators/${me.user_id}`)).data.money === null);
  check('a moderator cannot download payouts', (await api(helper, '/admin/export/payouts')).code === 'ROLE');
  check('a moderator cannot delete personal data', (await api(helper, `/admin/creators/${me.user_id}/personal-data`, { handle: me.handle }, 'DELETE')).code === 'ROLE');
  check('a moderator cannot remove staff', (await api(helper, `/admin/staff/${joined.data.user_id}`, undefined, 'DELETE')).code === 'ROLE');
  const bossId = (await api(boss, '/admin/me')).data.user_id;
  check('nobody removes their own access', (await api(boss, `/admin/staff/${bossId}`, undefined, 'DELETE')).code === 'SELF');
  check('removes a staff member', (await api(boss, `/admin/staff/${joined.data.user_id}`, undefined, 'DELETE')).status === 200);
  check('who then has no access, with the same sign-in', (await api(helper, '/admin/me')).code === 'NOT_STAFF');

  // Downloads
  const file = (await api(boss, '/admin/export/creators')).data;
  check('downloads creators without payout details', file.some((r) => r.email === creator.email) && !('payout_encrypted' in file[0]), file[0]);
  check('refuses an unknown download', (await api(boss, '/admin/export/staff')).status === 404);

  // Personal data
  check('deletion needs the handle typed exactly', (await api(boss, `/admin/creators/${me.user_id}/personal-data`, { handle: 'nope' }, 'DELETE')).code === 'CONFIRM');
  const gone = await api(boss, `/admin/creators/${me.user_id}/personal-data`, { handle: me.handle }, 'DELETE');
  check('deletes a creator’s personal data', gone.status === 200, gone.raw);
  const after = (await api(boss, `/admin/creators/${me.user_id}`)).data;
  check('no name, email, phone, payout or link is left', after.creator.email === 'deleted@deleted.invalid' && after.creator.phone === null && after.creator.payout_hint === null
    && !JSON.stringify(after).includes('Riya') && !JSON.stringify(after).includes(`@riya${run}`), after);
  check('their contact message is gone', !(await api(boss, '/admin/list/enquiries')).data.some((e) => e.email === creator.email));
  check('they can no longer work as a creator', (await api(creator, '/creator/accounts', { platform: 'youtube', url: 'https://www.youtube.com/@again' + run })).code === 'SUSPENDED');
  const log = (await api(boss, '/admin/list/audit')).data;
  check('each action is in the activity log, without personal data', ['creator.data_deleted', 'staff.removed', 'staff.joined', 'export.downloaded'].every((a) => log.some((l) => l.action === a))
    && !JSON.stringify(log.filter((l) => l.action === 'creator.data_deleted')).includes('Riya'));

  console.log(`\n${passed} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
