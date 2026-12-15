'use strict';
// Versions, queue, credits, card payments and YouTube. Video rendering is real; the payment
// provider and Google are local stand-ins (there are no real keys yet).
// Start the stack with the settings in STUB below, then: node e2e/studio.js
//   RAZORPAY_KEY_ID=rzp_test_x RAZORPAY_KEY_SECRET=secret RAZORPAY_WEBHOOK_SECRET=hook
//   RAZORPAY_API_BASE=http://127.0.0.1:3991 GOOGLE_CLIENT_ID=id GOOGLE_CLIENT_SECRET=secret
//   GOOGLE_API_BASE=http://127.0.0.1:3991 GOOGLE_TOKEN_URL=http://127.0.0.1:3991/token
//   GOOGLE_REVOKE_URL=http://127.0.0.1:3991/revoke node scripts/local.mjs --no-web
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const AUTH = 'http://127.0.0.1:3101/v1/auth';
const API = 'http://127.0.0.1:3120/v1';
const run = Date.now().toString(36);
let failures = 0;
let passed = 0;
const check = (label, ok, extra) => {
  if (ok) passed += 1; else failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${!ok && extra !== undefined ? ` :: ${JSON.stringify(extra)}` : ''}`);
};

const uploads = [];
let viewCount = 1000;
let uploadFails = false;
const stub = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const body = Buffer.concat(chunks);
    const send = (status, json, headers = {}) => { res.writeHead(status, { 'Content-Type': 'application/json', ...headers }); res.end(JSON.stringify(json)); };
    if (req.url === '/payment_links') {
      const input = JSON.parse(body);
      return send(200, { id: `plink_${input.reference_id}_${run}`, short_url: 'https://pay.example/abc' });
    }
    if (req.url === '/token') return send(200, { access_token: 'access', refresh_token: 'refresh' });
    if (req.url === '/revoke') return send(200, {});
    if (req.url.startsWith('/youtube/v3/channels')) return send(200, { items: [{ id: `UC${run}`, snippet: { title: 'Test Channel' } }] });
    if (req.url.startsWith('/upload/youtube/v3/videos')) {
      if (uploadFails) return send(403, { error: { message: 'quota exceeded' } });
      uploads.push({ metadata: JSON.parse(body) });
      return send(200, {}, { Location: 'http://127.0.0.1:3991/put' });
    }
    if (req.url === '/put') { uploads.at(-1).bytes = body.length; return send(200, { id: `yt${run}xyz` }); }
    if (req.url.startsWith('/youtube/v3/videos')) return send(200, { items: [{ id: `yt${run}xyz`, statistics: { viewCount: String(viewCount) } }] });
    return send(404, {});
  });
});

async function call(url, { token, body, method, headers, raw } = {}) {
  const res = await fetch(url, {
    method: method || (body === undefined && !raw ? 'GET' : 'POST'), redirect: 'manual',
    headers: { ...(raw ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const json = await res.clone().json().catch(() => null);
  return { status: res.status, data: json?.data ?? json, code: json?.error?.code, res };
}
const api = (user, p, body, method) => call(API + p, { token: user?.token, body, method });

const password = 'Str0ng-Passw0rd!9x';
async function account(name) {
  const email = `${name}-${run}@example.com`;
  const r = await call(`${AUTH}/register`, { body: { email, password, fullName: `Test ${name}` } });
  if (!r.data?.accessToken) throw new Error(`sign up failed for ${name}`);
  return { email, token: r.data.accessToken };
}
async function makeAdmin(name) {
  const user = await account(name);
  execFileSync(process.execPath, [path.join(__dirname, '../scripts/local.mjs'), 'admin', user.email]);
  return { ...user, token: (await call(`${AUTH}/login`, { body: { email: user.email, password } })).data.accessToken };
}
const waitForVersions = async (brand, cid) => {
  for (let i = 0; i < 120; i += 1) {
    const d = (await api(brand, `/brand/campaigns/${cid}/videos`)).data;
    if (!d.versions.some((v) => ['queued', 'rendering'].includes(v.status))) return d;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('versions never finished');
};

(async () => {
  await new Promise((r) => stub.listen(3991, '127.0.0.1', r));
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ctm-e2e-'));
  const sample = path.join(work, 'sample.mp4');
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '6', '-pix_fmt', 'yuv420p', '-shortest', sample]);

  const [boss, brand, otherBrand, creator, rival] = [await makeAdmin('s-boss'), await account('s-brand'), await account('s-other'), await account('s-creator'), await account('s-rival')];

  // Set up a live campaign
  const saved = await api(brand, '/brand/me', { name: 'Studio brand', legal_name: 'Studio Brand Ltd', contact_email: 'b@example.com' }, 'PUT');
  const brandId = saved.data.brand.id;
  await api(otherBrand, '/brand/me', { name: 'Other', legal_name: 'Other Ltd', contact_email: 'o@example.com' }, 'PUT');
  await api(boss, `/admin/brands/${brandId}`, { status: 'verified' });
  const soon = (d) => new Date(Date.now() + d * 86_400_000).toISOString();
  const cid = (await api(brand, '/brand/campaigns', { title: 'Studio film', objective: 'Test the video tools', brief: 'Show the product being used in daily life.', platforms: ['youtube'], starts_at: soon(-2), ends_at: soon(20), requested_budget_paise: 10_000_000 })).data.id;
  await api(brand, `/brand/campaigns/${cid}/submit`, {});
  await api(boss, `/admin/campaigns/${cid}/price`, { creator_pool_paise: 2_000_000, service_fee_paise: 0, operations_paise: 0 });
  await api(brand, `/brand/campaigns/${cid}/approve-price`, { accept_terms: true });
  await api(boss, `/admin/campaigns/${cid}/funds`, { kind: 'receipt', amount_paise: 2_000_000, method: 'bank', reference: `UTR-${run}` });
  await api(boss, `/admin/campaigns/${cid}/move`, { action: 'activate' });

  // Plans, credits, card payment
  const plan = (await api(boss, '/admin/plans', { name: `Starter ${run}`, price_minor: 5000, currency: 'USD', credits: 4, kind: 'pack' })).data;
  check('staff create a plan', plan.id > 0);
  check('a brand cannot create a plan', (await api(brand, '/admin/plans', { name: 'x', price_minor: 100, currency: 'USD', credits: 9 })).code === 'NOT_STAFF');
  check('plan is public', (await api(null, '/public/plans')).data.plans.some((p) => p.id === plan.id));
  check('a pack needs a monthly plan first', (await api(brand, '/brand/orders', { plan_id: plan.id })).code === 'NEEDS_PLAN');
  execFileSync('docker', ['exec', 'ctm-local-pg', 'psql', '-U', 'postgres', '-d', 'ctm_local', '-Atc', `INSERT INTO ctmarket.subscriptions (brand_id, plan_id, provider_id, status) VALUES (${brandId}, ${plan.id}, 'sub_${run}', 'active')`]);
  const order = await api(brand, '/brand/orders', { plan_id: plan.id });
  check('checkout gives the provider page', order.data.url === 'https://pay.example/abc', order.data);
  const balance = async () => (await api(brand, '/brand/credits')).data.balance;
  check('nothing is credited before payment', await balance() === 0);
  const linkId = `plink_ctm-order-`;
  const orderRow = execFileSync('docker', ['exec', 'ctm-local-pg', 'psql', '-U', 'postgres', '-d', 'ctm_local', '-Atc', `SELECT provider_link_id FROM ctmarket.orders WHERE provider_link_id LIKE '%_${run}' ORDER BY id DESC LIMIT 1`]).toString().trim();
  check('order stored', orderRow.startsWith(linkId), orderRow);
  const hook = (event, secret) => {
    const raw = JSON.stringify(event);
    return call(`${API}/public/payments/webhook`, { raw, headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': crypto.createHmac('sha256', secret).update(raw).digest('hex') } });
  };
  const paid = (amount) => ({ event: 'payment_link.paid', payload: { payment_link: { entity: { id: orderRow, amount_paid: amount, currency: 'USD' } }, payment: { entity: { id: `pay_${run}` } } } });
  check('a forged webhook is refused', (await hook(paid(5000), 'wrong')).status === 401);
  check('a short payment is refused', (await hook(paid(100), 'hook')).code === 'AMOUNT');
  check('a real webhook credits the plan', (await hook(paid(5000), 'hook')).status === 200 && await balance() === 4);
  await hook(paid(5000), 'hook');
  check('the same payment is never credited twice', await balance() === 4);
  const back = new URLSearchParams({ razorpay_payment_link_id: orderRow, razorpay_payment_link_reference_id: 'x', razorpay_payment_link_status: 'paid', razorpay_payment_id: 'pay_2', razorpay_signature: 'f'.repeat(64) });
  check('a forged return page adds nothing', (await call(`${API}/public/payments/return?${back}`)).res.headers.get('location').endsWith('payment=not-confirmed'));
  check('a reference cannot add credits twice', (await api(boss, `/admin/brands/${brandId}/credits`, { credits: 2, reason: 'Bank transfer', reference: `BT-${run}` })).status === 201
    && (await api(boss, `/admin/brands/${brandId}/credits`, { credits: 2, reason: 'Bank transfer', reference: `BT-${run}` })).code === 'DUPLICATE');

  // Upload and versions
  const send = (user, file) => call(`${API}/brand/campaigns/${cid}/videos?name=clip.mp4&rights=1`, { token: user.token, raw: file, headers: { 'Content-Type': 'application/octet-stream' } });
  check('another brand cannot upload here', (await send(otherBrand, fs.readFileSync(sample))).status === 404);
  check('a playlist posing as video is refused', (await send(brand, Buffer.from('#EXTM3U\n#EXT-X-TARGETDURATION:5\n#EXTINF:5,\nfile:///etc/passwd\n#EXT-X-ENDLIST\n'))).code === 'NOT_VIDEO');
  const uploaded = await send(brand, fs.readFileSync(sample));
  check('video uploaded', uploaded.status === 201, uploaded.data);
  const make = (input) => api(brand, `/brand/campaigns/${cid}/videos/${uploaded.data.id}/versions`, input);
  const hooks = [`It's 100% "real": try it\\now, [today]; %{n}`, 'नया जूता, आज ही'];
  check('not enough credits is refused', (await make({ hooks: ['one', 'two', 'three', 'four'], shapes: ['9:16', '1:1'] })).code === 'NO_CREDITS' && await balance() === 6);
  check('emoji and scripts the fonts cannot draw are refused', (await make({ hooks: ['Buy now \u{1F525}'], shapes: ['9:16'] })).code === 'INVALID' && (await make({ hooks: ['\u65B0\u978B'], shapes: ['9:16'] })).code === 'INVALID' && await balance() === 6);
  const made = await make({ hooks, captions: ['Get yours'], shapes: ['9:16', '1:1', '16:9'], start_offsets: [1] });
  check('six versions queued and charged', made.data.queued === 6 && await balance() === 0, made.data);
  const done = await waitForVersions(brand, cid);
  check('all six rendered, odd characters and Hindi included', done.versions.length === 6 && done.versions.every((v) => v.status === 'ready'), done.versions.map((v) => v.error));
  const file = async (user, vid) => call(`${API}/versions/${vid}/file`, { token: user.token });
  const sizes = {};
  for (const v of done.versions) {
    const target = path.join(work, `v${v.id}.mp4`);
    fs.writeFileSync(target, Buffer.from(await (await file(brand, v.id)).res.arrayBuffer()));
    sizes[v.shape] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', target]).toString().trim();
  }
  check('each shape has the right size', sizes['9:16'] === '1080,1920' && sizes['1:1'] === '1080,1080' && sizes['16:9'] === '1920,1080', sizes);
  if (process.env.KEEP_FRAME) execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', '1', '-i', path.join(work, `v${done.versions.find((v) => v.shape === '9:16' && /\p{Script=Devanagari}/u.test(v.hook)).id}.mp4`), '-frames:v', '1', process.env.KEEP_FRAME]);
  check('another brand cannot download', (await file(otherBrand, done.versions[0].id)).status === 404);
  check('a creator without it cannot download', (await file(creator, done.versions[0].id)).status === 404);

  // Creators and queue
  for (const [who, handle] of [[creator, `c${run}`], [rival, `r${run}`]]) {
    await api(who, '/creator/me', { display_name: handle, handle, email: 'c@example.com', country: 'IN', language: 'Hindi', adult: true, accept_terms: true }, 'PUT');
  }
  // YouTube connection
  const connect = await api(creator, '/creator/social/youtube/connect', {});
  const state = new URL(connect.data.url).searchParams.get('state');
  const cookie = connect.res.headers.getSetCookie()[0].split(';')[0];
  const callback = (s, c) => call(`${API}/public/social/youtube/callback?state=${s}&code=abc`, { headers: c ? { Cookie: c } : {} });
  check('a connection link used from another browser is refused', (await callback(state)).res.headers.get('location').endsWith('connect=failed'));
  check('channel connected', (await callback(state, cookie)).res.headers.get('location').endsWith('connect=connected'));
  const accounts = (await api(creator, '/creator/accounts')).data;
  check('the connected channel counts as verified', accounts.some((a) => a.platform === 'youtube' && a.status === 'verified'), accounts);
  const rivalAccount = (await api(rival, '/creator/accounts', { platform: 'youtube', url: `https://youtube.com/@r${run}` })).data;
  await api(boss, `/admin/accounts/${rivalAccount.id}`, { status: 'verified' });
  for (const who of [creator, rival]) await api(who, `/creator/campaigns/${cid}/apply`, { accept_campaign_terms: true });
  for (const a of (await api(boss, '/admin/list/applications')).data.filter((x) => x.status === 'applied')) await api(boss, `/admin/applications/${a.id}`, { status: 'accepted' });
  const claim = (who) => api(who, `/creator/campaigns/${cid}/claim`, {});
  check('nothing is handed out before the brand approves', (await claim(creator)).code === 'NONE_LEFT');
  const approved = await api(brand, `/brand/campaigns/${cid}/versions/review`, { ids: done.versions.map((v) => v.id), decision: 'approved' });
  check('brand approves all', approved.data.changed === 6, approved.data);
  const [mine, theirs] = await Promise.all([claim(creator), claim(rival)]);
  check('two creators get different videos', mine.data.version_id && theirs.data.version_id && mine.data.version_id !== theirs.data.version_id, [mine.data, theirs.data]);
  check('the holder can download', (await file(creator, mine.data.version_id)).status === 200);
  await claim(creator); await claim(creator);
  check('at most three at a time', (await claim(creator)).code === 'HOLD_LIMIT');
  check('a creator cannot post another creator’s video', (await api(creator, `/creator/queue/${theirs.data.version_id}/post/youtube`, { title: 'Hello there', confirm: true })).status === 404);

  // Posting to YouTube
  const publish = () => api(creator, `/creator/queue/${mine.data.version_id}/post/youtube`, { title: 'My new video', confirm: true });
  uploadFails = true;
  check('a failed upload leaves no post behind', (await publish()).code === 'YOUTUBE' && (await api(creator, '/creator/posts')).data.length === 0);
  uploadFails = false;
  const [one, two] = await Promise.all([publish(), publish()]);
  check('a double click uploads once', [one, two].filter((x) => x.status === 201).length === 1 && uploads.length === 1, [one.code, two.code]);
  check('upload is labelled as paid promotion with the disclosure', uploads[0].metadata.paidProductPlacementDetails.hasPaidProductPlacement === true && uploads[0].metadata.snippet.description.includes('#Ad') && uploads[0].bytes > 1000, uploads[0]);

  const sync = () => api(boss, '/admin/views/sync', {});
  viewCount = 250_000;
  check('view count read from YouTube', (await sync()).data.recorded === 1);
  check('unchanged counts are not recorded again', (await sync()).data.recorded === 0);
  const waiting = (await api(boss, '/admin/list/views')).data.find((s) => s.status === 'pending' && s.views === 250_000);
  const verified = await api(boss, `/admin/views/${waiting?.id}`, { decision: 'verify' });
  check('staff confirm it and Rs 2,500 accrues', verified.data.amount_paise === 250_000, verified.data);

  // Posting by hand with the queued video
  const byHand = await api(rival, `/creator/campaigns/${cid}/posts`, { platform: 'youtube', url: `https://youtu.be/hand${run}`, published_at: soon(-1), disclosed: true, version_id: theirs.data.version_id });
  check('a hand-posted queued video is linked', byHand.status === 201, byHand.data);
  check('one version cannot be claimed by two posts', (await api(rival, `/creator/campaigns/${cid}/posts`, { platform: 'youtube', url: `https://youtu.be/more${run}`, published_at: soon(-1), disclosed: true, version_id: theirs.data.version_id })).status === 409);
  check('channel can be disconnected', (await api(creator, '/creator/social/youtube', undefined, 'DELETE')).status === 200 && (await api(creator, '/creator/queue')).data.connections.youtube.account === null);

  fs.rmSync(work, { recursive: true, force: true });
  stub.close();
  console.log(`\n${passed} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
