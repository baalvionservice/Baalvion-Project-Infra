'use strict';
// Submit a video -> staff watch, price and make versions -> card payment -> one-click publish ->
// view totals. Video rendering is real; Google, Meta, TikTok and the gateway are local stand-ins
// (none of them has been tried for real). Start the stack with these, then: node e2e/reach.js
//   RAZORPAY_KEY_ID=rzp_test_x RAZORPAY_KEY_SECRET=secret RAZORPAY_WEBHOOK_SECRET=hook
//   RAZORPAY_API_BASE=http://127.0.0.1:3991 GOOGLE_CLIENT_ID=id GOOGLE_CLIENT_SECRET=secret
//   GOOGLE_API_BASE=http://127.0.0.1:3991 GOOGLE_TOKEN_URL=http://127.0.0.1:3991/token
//   GOOGLE_REVOKE_URL=http://127.0.0.1:3991/revoke META_APP_ID=id META_APP_SECRET=secret
//   META_GRAPH_BASE=http://127.0.0.1:3991 TIKTOK_CLIENT_KEY=id TIKTOK_CLIENT_SECRET=secret
//   TIKTOK_API_BASE=http://127.0.0.1:3991 node scripts/local.mjs --no-web
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const AUTH = 'http://127.0.0.1:3101/v1/auth';
const API = 'http://127.0.0.1:3120/v1';
const STUB = 'http://127.0.0.1:3991';
// With INSTAGRAM_APP_ID set, Instagram connects with its own sign-in instead of through Facebook.
const DIRECT = Boolean(process.env.INSTAGRAM_APP_ID);
const run = Date.now().toString(36);
const digits = String(Date.now());
let failures = 0;
let passed = 0;
const check = (label, ok, extra) => {
  if (ok) passed += 1; else failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${!ok && extra !== undefined ? ` :: ${JSON.stringify(extra)}` : ''}`);
};

// ---- Stand-ins. The sign-in "code" names the creator, so each gets their own accounts. ----
const sent = { youtube: [], instagram: [], facebook: [], tiktok: [] };
let facebookFails = false;
let serial = 0;
const stub = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const body = Buffer.concat(chunks);
    const url = new URL(req.url, STUB);
    const p = url.pathname;
    const form = () => new URLSearchParams(body.toString());
    const token = () => url.searchParams.get('access_token') || form().get('access_token');
    const send = (status, json, headers = {}) => { res.writeHead(status, { 'Content-Type': 'application/json', ...headers }); res.end(JSON.stringify(json)); };
    if (p === '/payment_links') {
      const input = JSON.parse(body);
      return send(200, { id: `plink_${input.reference_id}_${run}`, short_url: 'https://pay.example/abc' });
    }
    // Google
    if (p === '/token') {
      const who = form().get('code') || form().get('refresh_token');
      return send(200, { access_token: who, refresh_token: who });
    }
    if (p === '/revoke' || p === '/v2/oauth/revoke/') return send(200, {});
    if (p === '/youtube/v3/channels') {
      const who = req.headers.authorization.split(' ')[1];
      return send(200, { items: [{ id: `UC-${who}`, snippet: { title: `Channel ${who}` } }] });
    }
    if (p === '/upload/youtube/v3/videos') {
      sent.youtube.push({ metadata: JSON.parse(body) });
      return send(200, {}, { Location: `${STUB}/yt-put` });
    }
    if (p === '/yt-put') { serial += 1; sent.youtube.at(-1).bytes = body.length; return send(200, { id: `yt${run}${serial}` }); }
    if (p === '/youtube/v3/videos') return send(200, { items: url.searchParams.get('id').split(',').map((id) => ({ id, statistics: { viewCount: '1000' } })) });
    // TikTok
    if (p === '/v2/oauth/token/') {
      const who = form().get('code') || form().get('refresh_token').split('.')[0];
      return send(200, { access_token: who, refresh_token: `${who}.${Date.now()}`, open_id: `open-${who}` });
    }
    if (p === '/v2/user/info/') return send(200, { data: { user: { display_name: 'Tik creator' } }, error: { code: 'ok' } });
    if (p === '/v2/post/publish/creator_info/query/') return send(200, { data: { creator_nickname: 'Tik creator', privacy_level_options: ['PUBLIC_TO_EVERYONE', 'SELF_ONLY'] }, error: { code: 'ok' } });
    if (p === '/v2/post/publish/video/init/') {
      sent.tiktok.push({ init: JSON.parse(body) });
      return send(200, { data: { publish_id: `p_pub_${run}`, upload_url: `${STUB}/tt-put` }, error: { code: 'ok' } });
    }
    if (p === '/tt-put') { const last = sent.tiktok.at(-1); last.bytes = (last.bytes || 0) + body.length; return send(201, {}); }
    if (p === '/v2/post/publish/status/fetch/') return send(200, { data: { status: 'PUBLISH_COMPLETE', publicaly_available_post_id: [digits] }, error: { code: 'ok' } });
    if (p === '/v2/video/query/') return send(200, { data: { videos: [{ id: digits, view_count: 4000 }] }, error: { code: 'ok' } });
    // Instagram's own sign-in
    if (p === '/oauth/access_token') return send(200, { data: [{ access_token: form().get('code'), user_id: 'app-scoped' }] });
    if (p === '/access_token') return send(200, { access_token: url.searchParams.get('access_token'), expires_in: 5184000 });
    if (p === '/v23.0/me') { const who = token(); return send(200, { data: [{ user_id: `ig-${who}`, username: `ig_${who}` }] }); }
    // Meta
    if (p === '/v23.0/oauth/access_token') return send(200, { access_token: url.searchParams.get('code') || url.searchParams.get('fb_exchange_token') });
    if (p === '/v23.0/me/accounts') {
      const who = token();
      return send(200, { data: [{ id: `page-${who}`, name: `Page ${who}`, access_token: who, instagram_business_account: { id: `ig-${who}`, username: `ig_${who}` } }] });
    }
    if (p === '/v23.0/me/assigned_instagram_accounts') { const who = token(); return send(200, { data: [{ id: `ig-${who}`, username: `ig_${who}` }] }); }
    if (p === '/v23.0/me/permissions') return send(200, { success: true });
    if (/^\/v23\.0\/page-[^/]+\/videos$/.test(p)) {
      if (facebookFails) return send(400, { error: { message: 'Page cannot post right now' } });
      serial += 1;
      sent.facebook.push({ bytes: body.length, text: body.toString('latin1') });
      return send(200, { id: `${digits}${serial}` });
    }
    if (/^\/v23\.0\/ig-[^/]+\/media$/.test(p)) {
      serial += 1;
      sent.instagram.push({ caption: form().get('caption'), type: form().get('media_type') });
      const link = form().get('video_url');
      if (link) {
        // Instagram downloads the file; the test fetches the same link afterwards.
        sent.instagram.at(-1).link = link;
        return send(200, { id: `container${serial}` });
      }
      return send(200, { id: `container${serial}`, uri: `${STUB}/ig-put` });
    }
    if (p === '/ig-put') { sent.instagram.at(-1).bytes = body.length; return send(200, { success: true }); }
    if (p.startsWith('/v23.0/container')) return send(200, { status_code: 'FINISHED' });
    if (/^\/v23\.0\/ig-[^/]+\/media_publish$/.test(p)) { serial += 1; return send(200, { id: `media${serial}` }); }
    if (/^\/v23\.0\/media\d+\/insights$/.test(p)) return send(200, { data: [{ values: [{ value: 2000 }] }] });
    if (/^\/v23\.0\/media\d+$/.test(p)) return send(200, { permalink: `https://www.instagram.com/reel/r${run}${p.split('media')[1]}/` });
    if (/^\/v23\.0\/\d+$/.test(p)) {
      const id = p.split('/').pop();
      return send(200, url.searchParams.get('fields') === 'views' ? { views: 3000 } : { permalink_url: `/reel/${id}/` });
    }
    console.log(`stand-in: nothing for ${req.method} ${p}`);
    return send(404, { error: { message: 'unknown' } });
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
const until = async (what, read, done) => {
  for (let i = 0; i < 180; i += 1) {
    const value = await read();
    if (done(value)) return value;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${what} never finished`);
};
const psql = (sql) => execFileSync('docker', ['exec', 'ctm-local-pg', 'psql', '-U', 'postgres', '-d', 'ctm_local', '-Atc', sql]).toString().trim();

(async () => {
  await new Promise((r) => stub.listen(3991, '127.0.0.1', r));
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ctm-reach-'));
  const sample = path.join(work, 'sample.mp4');
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=720x1280:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '5', '-pix_fmt', 'yuv420p', '-shortest', sample]);

  const boss = await makeAdmin('x-boss');
  const [person, stranger, one, two, tik] = [await account('x-person'), await account('x-stranger'), await account('x-one'), await account('x-two'), await account('x-tik')];

  // ---- Any person submits a video ----
  const saved = await api(person, '/brand/me', { name: 'Riya Sharma', legal_name: 'Riya Sharma', contact_email: person.email }, 'PUT');
  check('a person, not a company, can sign up to promote', saved.status === 200, saved.data);
  await api(stranger, '/brand/me', { name: 'Other', legal_name: 'Other', contact_email: stranger.email }, 'PUT');
  const soon = (d) => new Date(Date.now() + d * 86_400_000).toISOString();
  const cid = (await api(person, '/brand/campaigns', {
    title: 'My dance video', objective: 'More views for my video', brief: 'A short dance video I want more people to see.',
    platforms: ['youtube', 'instagram', 'facebook', 'tiktok'], starts_at: soon(-1), ends_at: soon(30), requested_budget_paise: 1_000_000,
  })).data.id;
  const send = (user, query) => call(`${API}/brand/campaigns/${cid}/videos?name=dance.mp4${query}`, { token: user.token, raw: fs.readFileSync(sample), headers: { 'Content-Type': 'application/octet-stream' } });
  check('an upload without the ownership confirmation is refused', (await send(person, '')).code === 'RIGHTS');
  const video = await send(person, '&rights=1&ai=1');
  check('video submitted', video.status === 201 && video.data.ai_content === true, video.data);
  check('sent for review', (await api(person, `/brand/campaigns/${cid}/submit`, {})).status === 200);

  // ---- It arrives in the admin panel ----
  const inbox = (await api(boss, `/admin/campaigns/${cid}/videos`)).data;
  check('staff see the submitted video', inbox.videos.length === 1 && inbox.videos[0].rights_confirmed_at, inbox);
  const watch = (user) => call(`${API}/videos/${video.data.id}/file`, { token: user.token });
  check('staff can watch it', (await watch(boss)).res.headers.get('content-type') === 'video/mp4');
  check('its owner can watch it', (await watch(person)).status === 200);
  check('nobody else can watch it', (await watch(stranger)).status === 404 && (await watch(one)).status === 404);
  check('only staff can use the admin view', (await api(person, `/admin/campaigns/${cid}/videos`)).code === 'NOT_STAFF');

  // ---- Price, approval, card payment ----
  await api(boss, `/admin/campaigns/${cid}/price`, { creator_pool_paise: 600_000, service_fee_paise: 300_000, operations_paise: 100_000 });
  check('paying before approving the price is refused', (await api(person, `/brand/campaigns/${cid}/pay`, {})).code === 'STATE');
  await api(person, `/brand/campaigns/${cid}/approve-price`, { accept_terms: true });
  check('card payment page opens', (await api(person, `/brand/campaigns/${cid}/pay`, {})).data.url === 'https://pay.example/abc');
  const link = psql(`SELECT provider_link_id FROM ctmarket.orders WHERE campaign_id=${cid} ORDER BY id DESC LIMIT 1`);
  const event = JSON.stringify({ event: 'payment_link.paid', payload: { payment_link: { entity: { id: link, amount_paid: 1_000_000, currency: 'INR' } }, payment: { entity: { id: `pay_${run}` } } } });
  const hook = () => call(`${API}/public/payments/webhook`, { raw: event, headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': crypto.createHmac('sha256', 'hook').update(event).digest('hex') } });
  await hook();
  await hook();
  const money = (await api(person, `/brand/campaigns/${cid}`)).data;
  check('the payment funds the campaign, once', money.funded_paise === 1_000_000 && money.status === 'funded', { funded: money.funded_paise, status: money.status });
  const brandId = saved.data.brand.id;
  await api(boss, `/admin/brands/${brandId}`, { status: 'verified' });
  check('staff start the campaign', (await api(boss, `/admin/campaigns/${cid}/move`, { action: 'activate' })).data.status === 'active');

  // ---- Staff make and approve the versions ----
  const versions = `/admin/campaigns/${cid}/videos/${video.data.id}/versions`;
  const lines = Array.from({ length: 20 }, (_, i) => `Opening line ${i + 1}`);
  check('more than 360 at once is refused', (await api(boss, versions, { hooks: lines, styles: ['classic', 'mono', 'warm', 'clean', 'mint', 'lower', 'framed'], shapes: ['9:16', '1:1', '16:9'] })).code === 'TOO_MANY');
  const made = await api(boss, versions, { hooks: ['Watch this move', 'ये डांस देखो'], captions: ['New video'], shapes: ['9:16'], start_offsets: [0, 1, 2] });
  check('every line, shape and starting point becomes a version, free of credits', made.data.queued === 6 && made.data.credits === 0, made.data);
  const rendered = await until('versions', async () => (await api(boss, `/admin/campaigns/${cid}/videos`)).data, (d) => !d.versions.some((v) => ['queued', 'rendering'].includes(v.status)));
  check('all rendered', rendered.versions.every((v) => v.status === 'ready'), rendered.versions.map((v) => v.error));
  const ok = await api(boss, `/admin/campaigns/${cid}/versions/review`, { ids: rendered.versions.map((v) => v.id), decision: 'approved' });
  check('staff approve them in one go', ok.data.changed === 6, ok.data);

  // ---- Creators connect their accounts ----
  const join = async (user, handle, code, platforms, auto) => {
    await api(user, '/creator/me', { display_name: handle, handle, email: 'c@example.com', country: 'IN', language: 'Hindi', adult: true, accept_terms: true }, 'PUT');
    for (const platform of platforms) {
      const start = await api(user, `/creator/social/${platform}/connect`, {});
      const state = new URL(start.data.url).searchParams.get('state');
      const cookie = start.res.headers.getSetCookie()[0].split(';')[0];
      const back = await call(`${API}/public/social/${platform}/callback?state=${state}&code=${code}`, { headers: { Cookie: cookie } });
      check(`${handle} connects ${platform}`, back.res.headers.get('location').endsWith('connect=connected'), back.res.headers.get('location'));
    }
    await api(user, `/creator/campaigns/${cid}/apply`, { accept_campaign_terms: true, allow_auto_post: auto });
  };
  await join(one, `one${run}`, `a${run}`, ['youtube', 'instagram', 'facebook'], true);
  await join(two, `two${run}`, `b${run}`, ['facebook'], false);
  await join(tik, `tik${run}`, `t${run}`, ['tiktok'], true);
  for (const a of (await api(boss, '/admin/list/applications')).data.filter((x) => x.status === 'applied')) await api(boss, `/admin/applications/${a.id}`, { status: 'accepted' });
  check('tokens are not stored in readable form', !psql('SELECT tokens_encrypted FROM ctmarket.connections').includes(`a${run}`));

  // ---- One click ----
  const state = async () => (await api(boss, `/admin/campaigns/${cid}/publish`)).data;
  const before = await state();
  check('only accounts that gave permission are waiting', before.waiting_accounts === 3 && before.ready_videos === 6, before);
  check('a customer cannot publish', (await api(person, `/admin/campaigns/${cid}/publish`, {})).code === 'NOT_STAFF');
  const clicks = await Promise.all([api(boss, `/admin/campaigns/${cid}/publish`, {}), api(boss, `/admin/campaigns/${cid}/publish`, {})]);
  check('a double click queues each account once', clicks.filter((c) => c.status === 202).length === 1 && clicks.find((c) => c.status === 202).data.queued === 3, clicks.map((c) => c.data));
  const done = await until('publishing', state, (s) => !s.jobs.queued && !s.jobs.posting);
  check('three posts went out', done.jobs.done === 3 && !done.jobs.failed, done);
  check('YouTube upload is marked paid and AI-made', sent.youtube.length === 1 && sent.youtube[0].metadata.paidProductPlacementDetails.hasPaidProductPlacement && sent.youtube[0].metadata.status.containsSyntheticMedia === true && sent.youtube[0].bytes > 1000, sent.youtube);
  if (DIRECT) {
    // The service builds the link from the public address; here the website's /api maps to the service.
    const match = /\/api\/public\/media\/([\w.-]+)\?expires=(\d+)&sig=([0-9a-f]{64})$/.exec(sent.instagram[0].link || '');
    const file = match && await fetch(`${API}/public/media/${match[1]}?expires=${match[2]}&sig=${match[3]}`).then((r) => r.arrayBuffer());
    sent.instagram[0].bytes = file ? file.byteLength : 0;
  }
  check('Instagram Reel uploaded with the ad label', sent.instagram.length === 1 && sent.instagram[0].type === 'REELS' && sent.instagram[0].caption.includes('#Ad') && sent.instagram[0].bytes > 1000, sent.instagram.map((x) => x.caption));
  check('Facebook video uploaded with the ad label', sent.facebook.length === 1 && sent.facebook[0].bytes > 1000 && sent.facebook[0].text.includes('#Ad'));
  check('TikTok is never posted by staff', sent.tiktok.length === 0);
  const mine = (await api(one, '/creator/posts')).data;
  check('the creator sees the three posts', mine.length === 3 && mine.every((p) => p.status === 'approved'), mine.map((p) => p.url));
  check('a second click finds nobody new', (await api(boss, `/admin/campaigns/${cid}/publish`, {})).code === 'NOBODY');
  check('an automatic post cannot be claimed again by hand', (await api(one, `/creator/campaigns/${cid}/posts`, { platform: 'instagram', url: mine.find((p) => p.platform === 'instagram').url, published_at: soon(-0.5), disclosed: true })).code === 'DUPLICATE');

  // A failure is shown, the video goes back, and publishing again works.
  check('the creator turns permission on later', (await api(two, `/creator/campaigns/${cid}/auto-post`, { enabled: true }, 'PUT')).status === 200);
  facebookFails = true;
  await api(boss, `/admin/campaigns/${cid}/publish`, {});
  const failed = await until('publishing', state, (s) => !s.jobs.queued && !s.jobs.posting);
  check('a refused upload is listed with the reason', failed.jobs.failed === 1 && /cannot post/.test(failed.failures[0].error), failed);
  check('and its video is free again', failed.ready_videos === 3 && failed.waiting_accounts === 1, failed);
  facebookFails = false;
  await api(boss, `/admin/campaigns/${cid}/publish`, {});
  const again = await until('publishing', state, (s) => !s.jobs.queued && !s.jobs.posting);
  check('publishing again succeeds', again.jobs.done === 4, again);

  // ---- TikTok: the creator posts it themselves ----
  const claimed = (await api(tik, `/creator/campaigns/${cid}/claim`, {})).data.version_id;
  const options = (await api(tik, '/creator/social/tiktok/options')).data;
  check('TikTok choices never include private for paid posts', options.privacy.length === 1 && options.privacy[0] === 'PUBLIC_TO_EVERYONE', options);
  const tikPost = (privacy) => api(tik, `/creator/queue/${claimed}/post/tiktok`, { title: 'My TikTok', confirm: true, privacy });
  check('a private paid post is refused', (await tikPost('SELF_ONLY')).code === 'PRIVACY');
  const posted = await tikPost('PUBLIC_TO_EVERYONE');
  check('TikTok post marked as branded and AI-made', posted.status === 201 && sent.tiktok[0].init.post_info.brand_content_toggle === true && sent.tiktok[0].init.post_info.is_aigc === true && sent.tiktok[0].bytes === sent.tiktok[0].init.source_info.video_size, posted.data);

  // ---- Views ----
  // The admin totals cover the whole site, so compare with what was there before.
  const base = (await api(boss, '/admin/reach')).data;
  const sync = (await api(boss, '/admin/views/sync', {})).data;
  check('view counts read from all four platforms', sync.recorded === 5 && sync.failed.length === 0, sync);
  const total = 1000 + 2000 + 3000 * 2 + 4000;
  const early = (await api(boss, '/admin/reach')).data;
  check('admin sees reported totals, nothing checked yet', early.reported - base.reported === total && early.verified === base.verified && early.posts >= 5 && early.connected.length === 4, early);
  const bulk = (await api(boss, '/admin/views/verify-platform', {})).data;
  check('staff confirm platform counts in one go', bulk.verified === 5 && bulk.failed.length === 0, bulk);
  const late = (await api(boss, '/admin/reach')).data;
  check('admin total is now checked views', late.verified - base.verified === total, late);
  check('the customer sees the same total', (await api(person, '/brand/reach')).data.verified === total);
  check('each creator sees only their own', (await api(one, '/creator/reach')).data.verified === 6000 && (await api(tik, '/creator/reach')).data.verified === 4000);
  check('another customer sees nothing', (await api(stranger, '/brand/reach')).data.posts === 0);
  const spent = (await api(person, `/brand/campaigns/${cid}`)).data;
  check('rewards follow the checked views', spent.accrued_paise === total, spent.accrued_paise);

  if (DIRECT) {
    const link = `${API}${sent.instagram[0].link.replace(/^.*\/api\//, '/')}`;
    check('Instagram was given a signed link to the video', /sig=[0-9a-f]{64}/.test(link || ''), link);
    check('a changed link is refused', (await fetch(link.replace(/sig=../, 'sig=zz'))).status === 404 && (await fetch(link.replace(/expires=\d+/, 'expires=1'))).status === 404);
  }

  // ---- Leaving ----
  check('permission can be withdrawn', (await api(one, `/creator/campaigns/${cid}/auto-post`, { enabled: false }, 'PUT')).status === 200
    && (await api(one, '/creator/campaigns')).data.find((c) => c.id === cid).auto_post === false);
  await api(one, '/creator/social/facebook', undefined, 'DELETE');
  const left = (await api(one, '/creator/social')).data;
  check('an account can be disconnected', left.facebook.account === null && left.instagram.account !== null, left);

  fs.rmSync(work, { recursive: true, force: true });
  stub.close();
  console.log(`\n${passed} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
