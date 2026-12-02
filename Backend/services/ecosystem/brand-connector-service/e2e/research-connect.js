// Connecting a creator's own channel through Google and reading its analytics, against a STAND-IN Google (nothing here calls Google).
// Start the service with: GOOGLE_OAUTH_CLIENT_ID=cid GOOGLE_OAUTH_CLIENT_SECRET=csecret RESEARCH_TOKEN_KEY=<64 hex> RESEARCH_SITE_URL=http://site.test
// RESEARCH_CONNECT_LIMIT=2 GOOGLE_AUTH_URL=http://127.0.0.1:3995/auth GOOGLE_TOKEN_URL=http://127.0.0.1:3995/token GOOGLE_REVOKE_URL=http://127.0.0.1:3995/revoke
// GOOGLE_YT_API=http://127.0.0.1:3995/yt GOOGLE_ANALYTICS_URL=http://127.0.0.1:3995/analytics (the same settings must be in this process too).
const http = require('http');
const { token, call, expect, check, done } = require('./lib');

const ALL = ['https://www.googleapis.com/auth/youtube.readonly', 'https://www.googleapis.com/auth/yt-analytics.readonly', 'https://www.googleapis.com/auth/yt-analytics-monetary.readonly'];
const revoked = [];
let monetised = true;
const days = [['2026-11-29', 1000, 3000, 10, 2, 4.5], ['2026-11-30', 3000, 9000, 20, 3, 15.5]];

const fake = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const form = new URLSearchParams(body);
    const send = (code, data) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
    if (url.pathname === '/token') {
      if (form.get('client_id') !== 'cid' || form.get('client_secret') !== 'csecret') return send(401, { error: 'invalid_client' });
      if (form.get('grant_type') === 'refresh_token') return form.get('refresh_token').startsWith('rt-secret') ? send(200, { access_token: `at-${form.get('refresh_token')}` }) : send(400, { error: 'invalid_grant' });
      const code = form.get('code');
      const scope = code === 'noanalytics' ? ALL[0] : code === 'nomoney' ? ALL.slice(0, 2).join(' ') : ALL.join(' ');
      if (!['goodcode', 'second', 'nomoney', 'noanalytics', 'norefresh'].includes(code)) return send(400, { error: 'invalid_grant' });
      return send(200, { access_token: `at-${code}`, scope, ...(code === 'norefresh' ? {} : { refresh_token: `rt-secret-${code}` }) });
    }
    if (url.pathname === '/yt/channels') return send(200, { items: [{ id: req.headers.authorization.includes('second') ? `UC${'2'.repeat(22)}` : `UC${'1'.repeat(22)}`, snippet: { title: req.headers.authorization.includes('second') ? 'Second Channel' : 'My Channel' } }] });
    if (url.pathname === '/analytics') {
      const metrics = url.searchParams.get('metrics').split(',');
      if (metrics.includes('estimatedRevenue') && !monetised) return send(403, { error: 'forbidden' });
      const col = { views: 1, estimatedMinutesWatched: 2, subscribersGained: 3, subscribersLost: 4, estimatedRevenue: 5 };
      return send(200, { columnHeaders: [{ name: 'day' }, ...metrics.map((name) => ({ name }))], rows: days.map((d) => [d[0], ...metrics.map((m) => d[col[m]])]) });
    }
    if (url.pathname === '/revoke') { revoked.push(form.get('token')); return send(200, {}); }
    return send(404, {});
  });
});

// The browser that starts a connection gets a short-lived cookie; Google's answer is only accepted from that same browser.
const nonces = new Map(); // state -> cookie value that browser received
const callback = async (query, { cookie } = {}) => {
  const value = cookie === undefined ? nonces.get(query.state) : cookie;
  const res = await fetch(`${process.env.BASE}/media/public/research/connect/google/callback?${new URLSearchParams(query)}`, { redirect: 'manual', headers: value ? { Cookie: `rc_nonce=${value}` } : {} });
  return { status: res.status, location: res.headers.get('location') || '', setCookie: res.headers.get('set-cookie') || '' };
};
const stateFrom = (url) => new URL(url).searchParams.get('state');
const nonceOf = (setCookie) => (/rc_nonce=([^;]*)/.exec(setCookie || '') || [])[1] || '';
let startCookie = '';
const begin = async (who, label, body = {}) => {
  const res = await call(who, 'POST', '/media/me/research/channels/connect', body);
  const data = expect(label, res, 200);
  startCookie = res.headers.get('set-cookie') || '';
  nonces.set(stateFrom(data.url), nonceOf(startCookie));
  return data;
};

(async () => {
  await new Promise((ok) => fake.listen(3995, '127.0.0.1', ok));
  const db = require('../models');
  await db.MediaResearchSetting.upsert({ key: 'trial_days', value: 0 }); // the Free plan's limits are what these checks are about
  const google = require('../service/googleChannels');
  const base = '/media/me/research';
  const anna = token('anna'); const ben = token('ben'); const carl = token('carl', ['member'], { email_verified: false });
  const site = 'http://site.test/channels';

  expect('no sign-in', await call(null, 'GET', `${base}/channels`), 401);
  expect('unverified cannot connect', await call(carl, 'POST', `${base}/channels/connect`, {}), 403);

  // Starting: the address goes to Google asking for read-only access, offline, with a signed state.
  const started = await begin(anna, 'start');
  const asked = new URL(started.url);
  check('connecting asks for read-only channel and analytics access, offline', ALL.slice(0, 2).every((s) => asked.searchParams.get('scope').includes(s)) && asked.searchParams.get('access_type') === 'offline' && asked.searchParams.get('prompt') === 'consent');
  check('connecting does NOT ask for the revenue permission', !asked.searchParams.get('scope').includes(ALL[2]) && asked.searchParams.get('include_granted_scopes') === 'false');
  check('the browser gets a short-lived HttpOnly SameSite cookie limited to the connect path', /rc_nonce=[\w-]{20,}/.test(startCookie) && /HttpOnly/i.test(startCookie) && /SameSite=Lax/i.test(startCookie) && /Path=\/api\/connect/.test(startCookie) && /Max-Age=600/.test(startCookie));
  check('the redirect address is the site\'s callback', asked.searchParams.get('redirect_uri') === 'http://site.test/api/connect/google/callback' && asked.searchParams.get('client_id') === 'cid');

  // The way back: a bad state, a refusal and incomplete grants are all explained.
  check('a forged state is refused', (await callback({ code: 'goodcode', state: 'forged.1.2.3' })).location === `${site}?error=expired`);
  check('a refusal at Google is explained', (await callback({ error: 'access_denied', state: stateFrom(started.url) })).location === `${site}?error=denied`);
  check('no long-lived token is explained', (await callback({ code: 'norefresh', state: stateFrom(started.url) })).location === `${site}?error=no_refresh`);
  check('analytics access not granted is explained', (await callback({ code: 'noanalytics', state: stateFrom(started.url) })).location === `${site}?error=no_analytics`);
  check('an expired state is refused', (await callback({ code: 'goodcode', state: google.makeState('anna', Date.now() - 3_600_000) })).location === `${site}?error=expired`);

  // The state is bound to the browser that started the flow, is single use, and expires.
  const sFresh = await begin(anna, 'start for binding checks');
  const freshState = stateFrom(sFresh.url); const freshCookie = nonces.get(freshState);
  check('another browser (no cookie) is refused', (await callback({ code: 'goodcode', state: freshState }, { cookie: '' })).location === `${site}?error=expired`);
  check('another browser (someone else\'s cookie) is refused', (await callback({ code: 'goodcode', state: freshState }, { cookie: nonceOf(startCookie) === freshCookie ? 'forged-nonce-value-0000000000' : nonceOf(startCookie) })).location === `${site}?error=expired`);
  const wrongBrowser = await callback({ code: 'goodcode', state: freshState }, { cookie: 'another-browsers-nonce-000000' });
  check('a refused answer still clears the cookie', /rc_nonce=;/.test(wrongBrowser.setCookie) && /Max-Age=0/.test(wrongBrowser.setCookie));
  check('an expired state with the right cookie is refused', (await callback({ code: 'goodcode', state: google.makeState('anna', Date.now() - 3_600_000, { nonce: freshCookie }) }, { cookie: freshCookie })).location === `${site}?error=expired`);
  check('a state signed with the token-encryption key is refused (separate keys)', (() => { const p = google.makeState('anna', Date.now(), { nonce: freshCookie }).split('.').slice(0, 5).join('.'); const sig = require('crypto').createHmac('sha256', google.config().tokenKey).update(p).digest('base64url'); return google.readState(p + '.' + sig, freshCookie) === null; })());
  check('the genuine state and cookie are accepted', google.readState(freshState, freshCookie)?.userId === 'anna' && google.readState(freshState, freshCookie)?.mode === 'base');
  check('a state is for the user who started it', google.readState(google.makeState('ben', Date.now(), { nonce: 'n1' }), 'n1')?.userId === 'ben');
  check('tampering with the mode breaks the signature', google.readState(freshState.replace(/\.base\./, '.revenue.'), freshCookie) === null);

  // A real connection.
  const ok = await callback({ code: 'goodcode', state: stateFrom(started.url) });
  check('connecting lands back on the site as connected', ok.location === `${site}?connected=1`);
  const list = expect('list', await call(anna, 'GET', `${base}/channels`), 200);
  const mine = list.items[0];
  check('the channel and its real numbers are shown', mine.title === 'My Channel' && mine.views === 4000 && mine.watch_hours === 200 && mine.subs_net === 25);
  check('revenue is shown because YouTube provided it, with a real rate', mine.revenue === 20 && mine.rpm === 5 && mine.revenue_allowed === true);

  // The token is stored encrypted, and only readable with the key.
  const row = await db.MediaResearchConnection.findOne({ where: { user_id: 'anna' } });
  check('the stored token is encrypted', !row.token_enc.includes('rt-secret') && google.unseal(row.token_enc) === 'rt-secret-goodcode');
  check('the daily numbers were stored', (await db.MediaResearchConnectionDay.count({ where: { connection_id: row.id } })) === 2);

  // The same channel again updates it instead of duplicating it.
  const again = await begin(anna, 'start again');
  await callback({ code: 'goodcode', state: stateFrom(again.url) });
  check('no duplicate for the same channel', (await db.MediaResearchConnection.count({ where: { user_id: 'anna' } })) === 1);

  // A second channel, then the limit of 2.
  const s2 = await begin(anna, 'start for a second channel');
  await callback({ code: 'second', state: stateFrom(s2.url) });
  const over = await call(anna, 'POST', `${base}/channels/connect`, {});
  expect('over the limit', over, 409);
  check('says how many are allowed', /up to 2/.test(over.error?.message ?? ''));

  // No revenue is invented: a channel YouTube gives no revenue for shows none, and so does one that did not allow it.
  monetised = false;
  await db.MediaResearchConnection.update({ last_synced_at: new Date(Date.now() - 2 * 86_400_000) }, { where: { user_id: 'anna', youtube_channel_id: `UC${'1'.repeat(22)}` } });
  check('the daily job refreshes due channels', (await require('../controller/mediaResearchChannelsController').syncDue()) >= 1);
  const unmonetised = expect('list after', await call(anna, 'GET', `${base}/channels`), 200).items.find((c) => c.title === 'My Channel');
  check('no revenue and a plain reason when YouTube gives none', unmonetised.revenue === null && unmonetised.rpm === null && /Partner Programme/.test(unmonetised.note));
  const sb = await begin(ben, 'ben starts');
  await callback({ code: 'nomoney', state: stateFrom(sb.url) });
  const benChannel = expect('ben list', await call(ben, 'GET', `${base}/channels`), 200).items[0];
  check('without the revenue permission there is no revenue and the reason is clear', benChannel.revenue === null && benChannel.revenue_allowed === false && /permission was not granted/.test(benChannel.note));

  // The separate "Also show my revenue" step asks for the extra permission; declining it keeps the connection without revenue.
  const rev = await begin(ben, 'ben asks to add revenue', { revenue: true });
  const revUrl = new URL(rev.url);
  check('the revenue step asks for the revenue permission too', ALL.every((x) => revUrl.searchParams.get('scope').includes(x)));
  check('revenue declined at Google leaves the channel connected without it and says so', (await callback({ code: 'nomoney', state: stateFrom(rev.url) })).location === `${site}?connected=1&revenue=declined`);
  const afterDecline = expect('ben list after declining', await call(ben, 'GET', `${base}/channels`), 200).items[0];
  check('still no revenue after declining', afterDecline.revenue === null && afterDecline.revenue_allowed === false);
  monetised = true;
  const revOk = await begin(ben, 'ben asks again', { revenue: true });
  check('revenue accepted is reported and turns revenue on', (await callback({ code: 'goodcode', state: stateFrom(revOk.url) })).location === `${site}?connected=1&revenue=on`);
  const afterRev = expect('ben list after revenue', await call(ben, 'GET', `${base}/channels`), 200).items;
  check('the same channel was upgraded, not duplicated, and revenue now shows', afterRev.length === 1 && afterRev[0].revenue_allowed === true && afterRev[0].revenue === 20);
  monetised = false;

  // Privacy between users, and the hourly limit on manual refresh.
  expect('ben cannot read anna\'s channel', await call(ben, 'GET', `${base}/channels/${mine.id}`), 404);
  expect('ben cannot refresh it', await call(ben, 'POST', `${base}/channels/${mine.id}/sync`, {}), 404);
  expect('ben cannot disconnect it', await call(ben, 'POST', `${base}/channels/${mine.id}/disconnect`, {}), 404);
  expect('a manual refresh right after a sync is limited', await call(ben, 'POST', `${base}/channels/${benChannel.id}/sync`, {}), 429);
  const detail = expect('detail', await call(anna, 'GET', `${base}/channels/${mine.id}`), 200);
  check('detail has the daily series', detail.daily.length === 2);

  // Disconnecting revokes access at Google and deletes the token and every number.
  expect('disconnect', await call(anna, 'POST', `${base}/channels/${mine.id}/disconnect`, {}), 200);
  check('Google was told to revoke it', revoked.includes('rt-secret-goodcode'));
  check('the token and the numbers are gone', (await db.MediaResearchConnection.count({ where: { id: mine.id } })) === 0 && (await db.MediaResearchConnectionDay.count({ where: { connection_id: mine.id } })) === 0);
  expect('erase everything', await call(anna, 'POST', `${base}/erase`, {}), 200);
  check('erasing also disconnects the rest and revokes them', (await db.MediaResearchConnection.count({ where: { user_id: 'anna' } })) === 0 && revoked.includes('rt-secret-second'));

  fake.close();
  await db.sequelize.close();
  done();
})();
