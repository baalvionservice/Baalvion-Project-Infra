'use strict';
// Faults found while testing the three portals; each check fails without its fix.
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
  return { status: res.status, data: json?.data ?? json, code: json?.error?.code, message: json?.error?.message, raw: json };
}
const api = (user, p, body, method) => call(API + p, { token: user?.token, body, method });
const sql = (text) => execFileSync('docker', ['exec', '-i', 'ctm-local-pg', 'psql', '-U', 'postgres', '-d', 'ctm_local', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: text }).toString().trim();

const password = 'Str0ng-Passw0rd!9x';
const run = Date.now();
async function account(name) {
  const email = `${name}-${run}@example.com`;
  const r = await call(`${AUTH}/register`, { body: { email, password, fullName: `Test ${name}` } });
  if (!r.data?.accessToken) throw new Error(`sign up failed for ${name}: ${JSON.stringify(r.raw)}`);
  return { email, token: r.data.accessToken };
}

(async () => {
  const boss = await account('fx-boss');
  execFileSync(process.execPath, [local, 'admin', boss.email]);
  boss.token = (await call(`${AUTH}/login`, { body: { email: boss.email, password } })).data.accessToken;
  const [brand, creator, other] = [await account('fx-brand'), await account('fx-creator'), await account('fx-other')];
  const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

  for (const [user, name] of [[creator, 'fxa'], [other, 'fxb']]) {
    await api(user, '/creator/me', { display_name: name, handle: `${name}${run % 1e8}`, email: user.email, country: 'IN', language: 'Hindi', categories: [], adult: true, accept_terms: true }, 'PUT');
  }

  const add = (user, platform, url) => api(user, '/creator/accounts', { platform, url });
  check('a link from another site is not a YouTube account', (await add(creator, 'youtube', 'https://evil.example/@me')).code === 'LINK');
  check('a home page is not an account', (await add(creator, 'youtube', 'https://www.youtube.com/')).code === 'LINK');
  const bare = await add(creator, 'instagram', `instagram.com/fx${run}`);
  check('a link pasted without https:// is accepted', bare.data?.url === `https://www.instagram.com/fx${run}`, bare.raw);
  const added = await add(creator, 'youtube', `https://m.youtube.com/@fx${run}/?si=abc`);
  check('the profile link is saved in one spelling', added.data?.url === `https://www.youtube.com/@fx${run}`, added.raw);
  check('the same profile spelt differently is taken', (await add(other, 'youtube', `http://youtube.com/@FX${run}`)).code === 'ACCOUNT_TAKEN');
  await api(boss, `/admin/accounts/${added.data.id}`, { status: 'verified' });

  const brief = { title: `Fix film ${run}`, objective: 'Test the fixed faults', brief: 'Show the product being used in daily life.', platforms: ['youtube'], starts_at: new Date().toISOString(), ends_at: `${day(20)}T23:59:59Z`, requested_budget_paise: 10_000_000 };
  const short = await api(brand, '/brand/me', { name: 'F', legal_name: 'Fix Brand Ltd', contact_email: brand.email }, 'PUT');
  check('company saved', short.status === 200, short.raw);
  const bad = await api(brand, '/brand/campaigns', { ...brief, title: 'ab', requested_budget_paise: 500 });
  check('a form error is said in plain words', bad.message === 'Title must be at least 5 characters', bad.message);
  const low = await api(brand, '/brand/campaigns', { ...brief, requested_budget_paise: 500 });
  check('money limits are said in rupees', low.message === 'Requested budget must be at least 1,000', low.message);
  const brandId = short.data.brand.id;
  await api(boss, `/admin/brands/${brandId}`, { status: 'verified' });
  const cid = (await api(brand, '/brand/campaigns', brief)).data.id;
  await api(brand, `/brand/campaigns/${cid}/submit`, {});
  await api(boss, `/admin/campaigns/${cid}/price`, { creator_pool_paise: 2_000_000, service_fee_paise: 0, operations_paise: 0 });
  await api(brand, `/brand/campaigns/${cid}/approve-price`, { accept_terms: true });
  const money = (ref) => api(boss, `/admin/campaigns/${cid}/funds`, { kind: 'receipt', amount_paise: 2_000_000, method: 'bank', reference: ref });
  await money(`FX-${run}`);
  await api(boss, `/admin/campaigns/${cid}/move`, { action: 'activate' });
  await api(creator, `/creator/campaigns/${cid}/apply`, { accept_campaign_terms: true });
  const application = (await api(boss, '/admin/list/applications')).data.find((a) => a.campaign === brief.title);
  await api(boss, `/admin/applications/${application.id}`, { status: 'accepted' });

  const post = (url, published_at) => api(creator, `/creator/campaigns/${cid}/posts`, { platform: 'youtube', url, published_at, disclosed: true });
  check('a post from two days before the start is refused', (await post('https://youtu.be/before12345', day(-2))).code === 'WINDOW');
  const today = await post('https://youtu.be/today123456', day(0));
  check('a video posted on the first day is accepted', today.status === 201, today.raw);
  const pid = today.data?.id;
  await api(creator, `/creator/posts/${pid}/views`, { views: 500, evidence_url: 'https://example.com/a.png' });
  await api(boss, `/admin/posts/${pid}`, { status: 'rejected', note: 'No label' });
  check('refusing a post also closes its waiting view report', !(await api(boss, '/admin/list/views')).data.some((s) => s.status === 'pending' && s.handle === `fxa${run % 1e8}`));

  // A version whose 72 hours ran out.
  const [videoId] = sql(`INSERT INTO ctmarket.videos (campaign_id, original_name, file, size_bytes, duration_seconds, rights_confirmed_at) VALUES (${cid}, 'a.mp4', 'a.mp4', 1, 10, now()) RETURNING id`).split('\n');
  const creatorId = JSON.parse(Buffer.from(creator.token.split('.')[1], 'base64url')).sub;
  const version = (hours) => Number(sql(`INSERT INTO ctmarket.versions (video_id, campaign_id, shape, hook, credits, status, review, assigned_to, assigned_at, file)
    VALUES (${videoId}, ${cid}, '9:16', 'Hi ${hours}', 0, 'ready', 'approved', '${creatorId}', now() - interval '${hours} hours', 'fx-${run}-${hours}.mp4') RETURNING id`).split('\n')[0]);
  const [old, held] = [version(100), version(1)];
  const shown = (await api(brand, `/brand/campaigns/${cid}/videos`)).data.versions;
  check('an expired hold is no longer shown as held', shown.find((v) => v.id === old).held_by === null && shown.find((v) => v.id === held).held_by !== null, shown);
  const changed = await api(brand, `/brand/campaigns/${cid}/versions/review`, { ids: [old, held], decision: 'rejected' });
  check('the expired one can be rejected, the held one cannot', changed.data?.changed === 1, changed.raw);

  const second = (await post('https://youtu.be/second123456', day(0))).data.id;
  await api(boss, `/admin/posts/${second}`, { status: 'approved' });
  await api(boss, `/admin/campaigns/${cid}/move`, { action: 'complete' });
  const report = () => api(creator, `/creator/posts/${second}/views`, { views: 900, evidence_url: 'https://example.com/b.png' });
  check('views can still be reported just after completion', (await report()).status === 201);
  sql(`UPDATE ctmarket.campaigns SET starts_at = now() - interval '9 days', ends_at = now() - interval '3 days' WHERE id=${cid}`);
  check('views are refused once the campaign window has closed', (await report()).code === 'CAMPAIGN_STATE');

  const dropped = (await api(brand, '/brand/campaigns', { ...brief, title: `Dropped ${run}` })).data.id;
  sql(`UPDATE ctmarket.campaigns SET status='cancelled' WHERE id=${dropped}`);
  check('no money is recorded on a cancelled campaign', (await api(boss, `/admin/campaigns/${dropped}/funds`, { kind: 'receipt', amount_paise: 100, method: 'bank', reference: `C-${run}` })).code === 'STATE');

  // ---- drafts, removing things, applying again ----
  const draft = (await api(brand, '/brand/campaigns', { ...brief, title: `Draft ${run}` })).data.id;
  const saved = await api(brand, `/brand/campaigns/${draft}`, { ...brief, title: `Edited ${run}` }, 'PUT');
  const seen = (await api(brand, `/brand/campaigns/${draft}`)).data;
  check('a draft can be edited', saved.status === 200 && seen.title === `Edited ${run}` && seen.brief === brief.brief, saved.raw);
  check('a sent campaign cannot be edited or deleted', (await api(brand, `/brand/campaigns/${cid}`, brief, 'PUT')).code === 'STATE' && (await api(brand, `/brand/campaigns/${cid}`, undefined, 'DELETE')).code === 'STATE');
  check('a stranger cannot delete the draft', (await api(other, `/brand/campaigns/${draft}`, undefined, 'DELETE')).status >= 400);
  const clip = (campaign) => sql(`INSERT INTO ctmarket.videos (campaign_id, original_name, file, size_bytes, duration_seconds) VALUES (${campaign},'a.mp4','a-${run}-${campaign}.mp4',1,5) RETURNING id`);
  const clipId = clip(draft);
  const gone = await api(brand, `/brand/campaigns/${draft}/videos/${clipId}`, undefined, 'DELETE');
  check('an uploaded video can be removed', gone.data?.removed === true && sql(`SELECT removed_at IS NOT NULL FROM ctmarket.videos WHERE id=${clipId}`) === 't', gone.raw);
  const used = sql(`SELECT video_id FROM ctmarket.versions WHERE id=${held}`);
  const usedOn = sql(`SELECT campaign_id FROM ctmarket.videos WHERE id=${used}`);
  check('a video a creator holds cannot be removed', (await api(brand, `/brand/campaigns/${usedOn}/videos/${used}`, undefined, 'DELETE')).code === 'IN_USE');
  clip(draft);
  check('a draft is deleted with its videos', (await api(brand, `/brand/campaigns/${draft}`, undefined, 'DELETE')).data?.deleted === true && sql(`SELECT count(*) FROM ctmarket.videos WHERE campaign_id=${draft}`) === '0');

  const accountId = added.data.id;
  check('nobody else can remove your account', (await api(other, `/creator/accounts/${accountId}`, undefined, 'DELETE')).status === 404);
  check('a wrongly added account can be removed', (await api(creator, `/creator/accounts/${accountId}`, undefined, 'DELETE')).data?.removed === true);

  const company = (await api(brand, '/brand/me')).data.brand;
  await api(boss, `/admin/brands/${company.id}`, { status: 'rejected' });
  const again = await api(brand, '/brand/me', { name: company.name, legal_name: company.legal_name, contact_email: company.contact_email }, 'PUT');
  check('a refused company can send the same details again', again.data?.brand.status === 'pending', again.raw);

  const firstId = JSON.parse(Buffer.from(creator.token.split('.')[1], 'base64url')).sub;
  sql(`UPDATE ctmarket.creators SET status='suspended' WHERE user_id='${firstId}'`);
  const dispute = await api(creator, '/creator/disputes', { post_id: second, message: 'Please look at this post again.' });
  check('a suspended creator can still raise a dispute', dispute.status === 201, dispute.raw);

  const staffUser = await account('fx-staff');
  const staffId = JSON.parse(Buffer.from(staffUser.token.split('.')[1], 'base64url')).sub;
  sql(`INSERT INTO ctmarket.staff (user_id, name, role) VALUES ('${staffId}','Mod','moderator')`);
  const theirs = await api(staffUser, '/admin/overview');
  check('a moderator sees the work list but no money totals', theirs.data?.money === null && theirs.data.work.creators >= 0, theirs.raw);
  check('an admin still sees the money totals', (await api(boss, '/admin/overview')).data.money.cash_collected_paise >= 0);

  // ---- the reminder runs once a minute ----
  const otherId = sql(`SELECT user_id FROM ctmarket.creators WHERE handle LIKE 'fxb%' ORDER BY created_at DESC LIMIT 1`);
  sql(`UPDATE ctmarket.campaigns SET status='active', ends_at=now() + interval '9 days' WHERE id=${usedOn}`);
  sql(`UPDATE ctmarket.versions SET assigned_to='${otherId}', assigned_at=now() - interval '50 hours' WHERE id=${held}`);
  const reminders = () => sql(`SELECT count(*) FROM ctmarket.notifications WHERE user_id='${otherId}' AND title='One day left to post your video'`);
  for (let i = 0; i < 75 && reminders() === '0'; i += 1) await new Promise((r) => setTimeout(r, 1000));
  check('the creator is reminded a day before the video is given away', reminders() === '1', reminders());
  await new Promise((r) => setTimeout(r, 65_000));
  check('and only once', reminders() === '1', reminders());

  console.log(`\n${passed} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
