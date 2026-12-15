'use strict';
// Developer API: keys, what a key can and cannot do, repeated requests, limits, and the full path from
// upload to download. Needs `node scripts/local.mjs reset` then `node scripts/local.mjs --no-web`, and ffmpeg.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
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
async function call(url, { token, body, method, raw, headers } = {}) {
  const res = await fetch(url, {
    method: method || (body === undefined && !raw ? 'GET' : 'POST'),
    headers: { ...(raw ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const json = await res.clone().json().catch(() => null);
  return { status: res.status, data: json?.data ?? json, code: json?.error?.code, message: json?.error?.message, res };
}
const portal = (user, p, body, method) => call(API + p, { token: user.token, body, method });
const sql = (text) => execFileSync('docker', ['exec', '-i', 'ctm-local-pg', 'psql', '-U', 'postgres', '-d', 'ctm_local', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: text }).toString().trim();
const password = 'Str0ng-Passw0rd!9x';
const run = Date.now();
async function account(name) {
  const email = `${name}-${run}@example.com`;
  const r = await call(`${AUTH}/register`, { body: { email, password, fullName: `Test ${name}` } });
  if (!r.data?.accessToken) throw new Error(`sign up failed for ${name}`);
  return { email, token: r.data.accessToken };
}
const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString();

(async () => {
  const boss = await account('api-boss');
  execFileSync(process.execPath, [local, 'admin', boss.email]);
  boss.token = (await call(`${AUTH}/login`, { body: { email: boss.email, password } })).data.accessToken;
  const [owner, member, other] = [await account('api-owner'), await account('api-member'), await account('api-other')];
  const brand = (await portal(owner, '/brand/me', { name: 'Api Brand', legal_name: 'Api Brand Pvt Ltd', contact_email: owner.email }, 'PUT')).data.brand;
  await portal(other, '/brand/me', { name: 'Other Brand', legal_name: 'Other Brand Pvt Ltd', contact_email: other.email }, 'PUT');
  await portal(boss, `/admin/brands/${brand.id}`, { status: 'verified' });
  const invite = (await portal(owner, '/brand/team', { email: member.email })).data;
  await portal(member, '/brand/join', { token: new URL(invite.link).searchParams.get('invite') });

  // ---- keys ----
  check('a key needs a company', (await portal(boss, '/brand/api-keys', { name: 'x' })).code === 'NO_BRAND');
  check('a team member cannot make keys', (await portal(member, '/brand/api-keys', { name: 'Member key' })).code === 'OWNER_ONLY');
  check('a team member cannot list keys', (await portal(member, '/brand/api-keys')).code === 'OWNER_ONLY');
  const made = await portal(owner, '/brand/api-keys', { name: 'Server' });
  const key = made.data?.key;
  check('the owner makes a key and sees it once', made.status === 201 && /^ctm_[A-Za-z0-9_-]{43}$/.test(key), made.data);
  const listed = (await portal(owner, '/brand/api-keys')).data;
  check('the list shows a short start but never the key', listed.length === 1 && listed[0].prefix === key.slice(0, 10) && !JSON.stringify(listed).includes(key), listed);
  check('only a hash is stored', sql(`SELECT count(*) FROM ctmarket.api_keys WHERE key_hash='${key}'`) === '0' && sql('SELECT length(key_hash) FROM ctmarket.api_keys LIMIT 1') === '64');
  const extra = [];
  for (let i = 0; i < 4; i += 1) extra.push((await portal(owner, '/brand/api-keys', { name: `K${i}` })).data);
  check('five keys at most', (await portal(owner, '/brand/api-keys', { name: 'Sixth' })).code === 'TOO_MANY');
  await portal(owner, `/brand/api-keys/${extra[0].id}`, undefined, 'DELETE');
  const revokedKey = extra[0].key;

  // ---- who gets in ----
  const api = (p, o = {}) => call(`${API}/api${p}`, { token: key, ...o });
  check('no key is refused', (await call(`${API}/api/credits`)).status === 401);
  check('a made-up key is refused', (await call(`${API}/api/credits`, { token: `ctm_${'a'.repeat(43)}` })).status === 401);
  check('a revoked key is refused', (await call(`${API}/api/credits`, { token: revokedKey })).status === 401);
  check('a login token is not a key', (await call(`${API}/api/credits`, { token: owner.token })).status === 401);
  check('a key is not a login token', (await call(`${API}/brand/campaigns`, { token: key })).status === 401);
  check('the key works', (await api('/credits')).data?.balance === 0);
  check('use is recorded', sql("SELECT count(*) FROM ctmarket.api_keys WHERE last_used_at IS NOT NULL") === '1');

  // ---- what a key may not do ----
  for (const [method, p] of [['GET', '/me'], ['GET', '/team'], ['PUT', '/company'], ['POST', '/subscription'], ['GET', '/invoices'], ['POST', '/orders'], ['GET', '/api-keys'], ['POST', '/campaigns/1/pay']]) {
    const r = await api(p, { method });
    check(`${method} ${p} is not part of the API`, r.status === 404 && r.code === 'NOT_FOUND', r.data);
  }
  check('staff routes are out of reach', (await api('/../admin/overview')).status !== 200 && (await call(`${API}/api/admin/overview`, { token: key })).status === 404);

  // ---- campaigns ----
  const campaign = { title: `API campaign ${run}`, objective: 'More views for my launch', brief: 'A short brief that is long enough to be accepted by the form.', platforms: ['youtube'], starts_at: day(0), ends_at: day(30), requested_budget_paise: 500_000 };
  check('invalid input gets a clear message', (await api('/campaigns', { body: { ...campaign, title: 'x' } })).status === 400);
  const created = await api('/campaigns', { body: campaign });
  const cid = created.data?.id;
  check('a campaign can be created', created.status === 201 && Boolean(cid), created.data);
  check('campaigns can be listed', (await api('/campaigns')).data.some((c) => c.id === cid));
  check('one campaign can be read', (await api(`/campaigns/${cid}`)).data?.campaign?.id === cid || (await api(`/campaigns/${cid}`)).status === 200);
  const otherKey = (await portal(other, '/brand/api-keys', { name: 'Theirs' })).data.key;
  check('another company cannot see it', (await call(`${API}/api/campaigns/${cid}`, { token: otherKey })).status === 404 && !(await call(`${API}/api/campaigns`, { token: otherKey })).data.some((c) => c.id === cid));

  // ---- upload, versions, download ----
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ctm-api-'));
  const sample = path.join(work, 'sample.mp4');
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=720x1280:rate=30', '-t', '4', '-pix_fmt', 'yuv420p', sample]);
  const file = fs.readFileSync(sample);
  const octet = { 'Content-Type': 'application/octet-stream' };
  check('an upload without the rights confirmation is refused', (await api(`/campaigns/${cid}/videos?name=a.mp4`, { raw: file, headers: octet })).code === 'RIGHTS');
  const up = await api(`/campaigns/${cid}/videos?name=clip.mp4&rights=1`, { raw: file, headers: octet });
  const vid = up.data?.id;
  check('a video can be uploaded', up.status === 201 && Boolean(vid), up.data);
  const want = { hooks: ['Watch this first'], shapes: ['9:16'], styles: ['classic'] };
  check('versions need credits', (await api(`/campaigns/${cid}/videos/${vid}/versions`, { body: want })).code === 'NO_CREDITS');
  sql(`INSERT INTO ctmarket.credit_entries (brand_id, credits, reason, reference) VALUES (${brand.id}, 10, 'Test', 'api-test-${run}')`);
  const idem = { 'Idempotency-Key': `test-key-${run}` };
  const first = await api(`/campaigns/${cid}/videos/${vid}/versions`, { body: want, headers: idem });
  const again = await api(`/campaigns/${cid}/videos/${vid}/versions`, { body: want, headers: idem });
  check('versions are queued and charged', first.status === 201 && first.data.queued === 1 && (await api('/credits')).data.balance === 9, first.data);
  check('the same request sent again is carried out once', again.status === 201 && again.res.headers.get('idempotent-replay') === 'true' && JSON.stringify(again.data) === JSON.stringify(first.data) && (await api('/credits')).data.balance === 9, again.data);
  check('the same key for another request is refused', (await api(`/campaigns/${cid}/videos/${vid}/versions`, { body: { ...want, hooks: ['Something else'] }, headers: idem })).code === 'IDEMPOTENCY_MISMATCH');
  check('a short Idempotency-Key is refused', (await api(`/campaigns/${cid}/videos/${vid}/versions`, { body: want, headers: { 'Idempotency-Key': 'x' } })).status === 400);
  check('a failed request leaves no stored reply', (await api(`/campaigns/${cid}/videos/${vid}/versions`, { body: { hooks: [] }, headers: { 'Idempotency-Key': `bad-key-${run}` } })).status === 400
    && sql(`SELECT count(*) FROM ctmarket.api_idempotency WHERE idem_key='bad-key-${run}'`) === '0');
  let list;
  for (let i = 0; i < 90; i += 1) {
    list = (await api(`/campaigns/${cid}/videos`)).data;
    if (list?.versions?.every((v) => v.status === 'ready' || v.status === 'failed')) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  const version = list.versions[0];
  check('the version is made', list.versions.length === 1 && version.status === 'ready', list);
  const download = await call(`${API}/api/versions/${version.id}/file`, { token: key });
  check('the finished video can be downloaded', download.status === 200 && download.res.headers.get('content-type') === 'video/mp4' && (await download.res.arrayBuffer()).byteLength > 10_000);
  check('another company cannot download it', (await call(`${API}/api/versions/${version.id}/file`, { token: otherKey })).status === 404);
  check('versions can be approved', (await api(`/campaigns/${cid}/versions/review`, { body: { ids: [version.id], decision: 'approved' } })).data?.changed === 1);
  check('the source video can be downloaded', (await call(`${API}/api/videos/${vid}/file`, { token: key })).status === 200);

  // ---- limits ----
  const burst = await Promise.all(Array.from({ length: 70 }, () => api('/credits')));
  check('more than 60 calls a minute are slowed down', burst.some((r) => r.status === 429), burst.map((r) => r.status).filter((s) => s !== 200));
  check('other keys are not affected', (await call(`${API}/api/credits`, { token: otherKey })).status === 200);

  console.log(`\n${passed} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
