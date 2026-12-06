// Rank tracking over time, against a pretend YouTube. Start the service on a fresh database (migrations 001-027) with
// YOUTUBE_API_KEY=test-key-123 YOUTUBE_API_BASE=http://127.0.0.1:3293 RESEARCH_DAILY_QUOTA=1000 RESEARCH_PUBLIC_DAILY_QUOTA=1000 RESEARCH_RANK_LIMIT=2 TRUST_PROXY_HOPS=2
// The test opens the same database itself, so give it the same DB_* settings.
process.env.YOUTUBE_API_KEY = 'test-key-123';
process.env.YOUTUBE_API_BASE = 'http://127.0.0.1:3293';
const http = require('http');
const { token, call, expect, check, done } = require('./lib');

const KEY = 'test-key-123';
const MINE = `UC${'m'.repeat(22)}`;
const RIVAL = `UC${'r'.repeat(22)}`;
const VID = 'ABCDEFGHIJK';
const OTHER = 'LMNOPQRSTUV';
const ABSENT = 'ZZZZZZZZZZZ';
const vid = (n) => `v${String(n).padStart(10, '0')}`;
// Search results: VID is 3rd, MINE owns the 7th and 9th, OTHER is 50th. Position changes if `shift` is set.
let shift = 0; let searches = 0; const queries = [];
const results = () => {
  const out = Array.from({ length: 50 }, (_, i) => ({ id: { videoId: vid(i + 1) }, snippet: { channelId: `UC${'x'.repeat(22)}` } }));
  out[2 + shift] = { id: { videoId: VID }, snippet: { channelId: RIVAL } };
  out[6] = { id: { videoId: vid(907) }, snippet: { channelId: MINE } }; out[8] = { id: { videoId: vid(909) }, snippet: { channelId: MINE } };
  out[49] = { id: { videoId: OTHER }, snippet: { channelId: RIVAL } };
  return out;
};
const body = (res, data) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
const fake = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.searchParams.get('key') !== KEY) { res.writeHead(403); return res.end('{}'); }
  const path = url.pathname.slice(1);
  if (path === 'search') { searches += 1; queries.push(`${url.searchParams.get('q')}|${url.searchParams.get('regionCode')}|${url.searchParams.get('relevanceLanguage')}|${url.searchParams.get('maxResults')}`); return body(res, { items: results() }); }
  if (path === 'videos') { const id = url.searchParams.get('id'); return body(res, { items: id === ABSENT ? [] : [{ id, snippet: { title: `Title of ${id}` } }] }); }
  res.writeHead(404); res.end('{}');
});

(async () => {
  await new Promise((ok) => fake.listen(3293, '127.0.0.1', ok));
  const db = require('../models');
  const research = require('../service/research');
  const rank = require('../service/researchRank');
  const base = '/media/me/research';
  await db.MediaResearchSetting.upsert({ key: 'trial_days', value: 0 });
  const anna = token('anna'); const ben = token('ben'); const carl = token('carl', ['member'], { email_verified: false });
  const add = (who, extra) => call(who, 'POST', `${base}/rank`, { q: 'Budget  Travel', region: 'us', language: 'EN', ...extra });
  const quota = async () => research.quotaStatus(db);

  expect('no sign-in', await call(null, 'GET', `${base}/rank`), 401);
  const empty = expect('empty list', await call(anna, 'GET', `${base}/rank`), 200);
  check('empty list says the limit and that YouTube is on', empty.items.length === 0 && empty.limit === 2 && empty.used === 0 && empty.enabled === true);
  expect('unverified cannot add', await add(carl, { kind: 'video', ref: VID }), 403);
  expect('keyword too short', await call(anna, 'POST', `${base}/rank`, { q: 'a', kind: 'video', ref: VID }), 400);
  expect('unknown kind', await add(anna, { kind: 'channel', ref: VID }), 400);
  expect('extra field refused', await add(anna, { kind: 'video', ref: VID, user_id: 'ben' }), 400);
  expect('a channel link is not a video', await add(anna, { kind: 'video', ref: 'https://www.youtube.com/@somebody' }), 400);
  expect('a video YouTube does not have', await add(anna, { kind: 'video', ref: ABSENT }), 404);
  expect('someone else has no connected channel with that id', await add(anna, { kind: 'connected', ref: 99999 }), 404);

  const a1 = expect('follow a video by link', await add(anna, { kind: 'video', ref: `https://youtu.be/${VID}` }), 201);
  check('keyword and region are cleaned, label comes from YouTube', a1.q === 'budget travel' && a1.region === 'US' && a1.language === 'en' && a1.target_label === `Title of ${VID}` && a1.latest === null);
  const again = expect('same again', await add(anna, { kind: 'video', ref: VID }), 200);
  check('the same follow is one follow', again.id === a1.id && (await db.MediaResearchRankTrack.count({ where: { user_id: 'anna' } })) === 1);

  const conn = await db.MediaResearchConnection.create({ user_id: 'anna', youtube_channel_id: MINE, title: 'My Channel', token_enc: 'x' });
  const theirs = await db.MediaResearchConnection.create({ user_id: 'ben', youtube_channel_id: RIVAL, title: 'Ben Channel', token_enc: 'x' });
  expect("someone else's connected channel", await add(anna, { kind: 'connected', ref: theirs.id }), 404);
  const a2 = expect('follow my connected channel', await add(anna, { kind: 'connected', ref: conn.id }), 201);
  check('channel follow', a2.kind === 'channel' && a2.target_id === MINE && a2.target_label === 'My Channel');
  const rival = await db.MediaResearchChannel.create({ youtube_id: RIVAL, title: 'Rival', added_by: 'x' });
  await db.MediaResearchUserTrack.create({ user_id: 'anna', channel_id: rival.id });
  const full = expect('over the plan limit', await add(anna, { kind: 'tracked', ref: rival.id }), 409);
  check('limit message', full === undefined);
  const plan = expect('plan shows rank tracking', await call(anna, 'GET', `${base}/plan`), 200);
  check('plan limits and usage', plan.limits.rank_tracks === 2 && plan.usage.rank_tracks === 2);

  // Checking now: one search serves everyone following the same keyword.
  const ben1 = expect('ben follows the same keyword', await call(ben, 'POST', `${base}/rank`, { q: 'budget travel', kind: 'video', ref: VID }), 201);
  const q0 = await quota(); const s0 = searches;
  const checked = expect('check now', await call(anna, 'POST', `${base}/rank/${a1.id}/check`), 200);
  check('position 3', checked.latest.rank === 3);
  check('one search of 50 results was made, with the right filters', searches === s0 + 1 && queries[queries.length - 1] === 'budget travel|US|en|50');
  const q1 = await quota();
  check('one search was counted, and no units', q1.searches - q0.searches === 1 && q1.used === q0.used);
  const list = expect('list', await call(anna, 'GET', `${base}/rank`), 200);
  const l1 = list.items.find((i) => i.id === a1.id); const l2 = list.items.find((i) => i.id === a2.id);
  check('the video is at 3', l1.latest.rank === 3 && l1.points.length === 1 && l1.best === 3);
  check("a channel's position is its best video (7th)", l2.latest.rank === 7);
  const benList = expect("ben's list", await call(ben, 'GET', `${base}/rank`), 200);
  check("ben's follow got the same search for free", benList.items[0].latest.rank === 3 && benList.items.length === 1 && ben1.id === benList.items[0].id);
  const soon = await call(anna, 'POST', `${base}/rank/${a1.id}/check`);
  check('checking again at once is refused and spends nothing', soon.status === 429 && soon.error.code === 'TOO_SOON' && searches === s0 + 1);
  expect('not your tracker: check', await call(ben, 'POST', `${base}/rank/${a1.id}/check`), 404);
  expect('not your tracker: remove', await call(ben, 'POST', `${base}/rank/${a1.id}/remove`), 404);
  check("one person's list never holds another's", !JSON.stringify(benList).includes('My Channel'));

  // Not found, and movement over days (written as the daily job would write them).
  const gone = await db.MediaResearchRankTrack.create({ user_id: 'ben', q: 'budget travel', region: 'US', language: 'en', kind: 'video', target_id: ABSENT, target_label: 'Gone' });
  const day = (n) => new Date(Date.now() + n * 86_400_000);
  const spare = async () => ({ units: 100000, searches: 100 });
  const api = research.makeApi(db, { fetcher: async (u) => ({ ok: true, status: 200, json: async () => ({ items: results() }), text: async () => '' }), now: () => day(1).getTime() });
  shift = 2; // the video drops from 3rd to 5th
  check('daily job: one search for the one keyword', (await rank.runDue({ api, now: day(1).getTime(), spare })) === 1);
  const after = (await call(anna, 'GET', `${base}/rank`)).data.items.find((i) => i.id === a1.id);
  check('two days now, position 5, moved down by 2', after.points.length === 2 && after.latest.rank === 5 && after.moved === -2 && after.best === 3);
  const benAll = (await call(ben, 'GET', `${base}/rank`)).data.items.find((i) => i.id === gone.id);
  check('a video that is not in the first 50 is recorded as not found', benAll.latest.rank === null && benAll.points.length === 1 && benAll.points[0].rank === null);
  check('running the job again the same day does nothing', (await rank.runDue({ api, now: day(1).getTime(), spare })) === 0);
  check('a low allowance stops it before any search', (await rank.runDue({ api, now: day(2).getTime(), spare: async () => ({ units: 100000, searches: 0 }) })) === 0);
  check('range filter drops old days', (await call(anna, 'GET', `${base}/rank?days=30`)).data.days === 30);
  check('bad range falls back to 90', (await call(anna, 'GET', `${base}/rank?days=7`)).data.days === 90);

  // Suspended people are skipped; people over their plan limit (after a downgrade) only have their oldest follows checked.
  await db.MediaResearchBlock.create({ user_id: 'ben', reason: 'test', created_by: 'x' });
  const t2 = await db.MediaResearchRankTrack.create({ user_id: 'anna', q: 'solo trip', region: 'IN', language: 'en', kind: 'video', target_id: VID, target_label: 'Overflow' });
  const t3 = await db.MediaResearchRankTrack.create({ user_id: 'anna', q: 'solo trip', region: 'IN', language: 'hi', kind: 'video', target_id: VID, target_label: 'Overflow 2' });
  const s1 = searches;
  const fetched = []; const api3 = research.makeApi(db, { fetcher: async (u) => { fetched.push(new URL(u).searchParams.get('q') + new URL(u).searchParams.get('relevanceLanguage')); return { ok: true, status: 200, json: async () => ({ items: results() }), text: async () => '' }; }, now: () => day(3).getTime() });
  const ran = await rank.runDue({ api: api3, now: day(3).getTime(), spare });
  check('suspended skipped, over-limit follow not checked: only the budget travel keyword runs', ran === 1 && fetched.length === 1 && fetched[0] === 'budget travelen' && searches === s1);
  check('the over-limit follows have no check', (await db.MediaResearchRankCheck.count({ where: { track_id: [t2.id, t3.id] } })) === 0);
  check("ben's follow was not touched while suspended", (await db.MediaResearchRankCheck.count({ where: { track_id: ben1.id, day: rank.dayOf(day(3).getTime()) } })) === 0);

  // Allowance: a check now is refused when the day's allowance is gone, and nothing is half-written.
  await db.sequelize.query('UPDATE brand.media_research_quota SET searches = 100');
  await db.MediaResearchRankCheck.destroy({ where: { track_id: a1.id } });
  const spent = await call(anna, 'POST', `${base}/rank/${a1.id}/check`);
  check('allowance used up: refused with a clear error', spent.status === 429 && spent.error.code === 'QUOTA');
  check('and no position was invented', (await db.MediaResearchRankCheck.count({ where: { track_id: a1.id } })) === 0);

  // Privacy: export holds the history, erase removes everything.
  const exp = expect('export', await call(anna, 'GET', `${base}/export`), 200);
  check('export has the follows with positions', exp.rank_tracking.length === 4 && exp.rank_tracking.every((r) => 'keyword' in r && Array.isArray(r.positions)) && JSON.stringify(exp).includes('Overflow'));
  expect('remove one', await call(anna, 'POST', `${base}/rank/${a2.id}/remove`), 200);
  check('removing deletes its history', (await db.MediaResearchRankCheck.count({ where: { track_id: a2.id } })) === 0);
  expect('erase my data', await call(anna, 'POST', `${base}/erase`, {}), 200);
  check('erase removes follows and history', (await db.MediaResearchRankTrack.count({ where: { user_id: 'anna' } })) === 0 && (await db.MediaResearchRankCheck.count({ where: { track_id: [a1.id, a2.id, t2.id] } })) === 0);
  check("ben's data is untouched", (await db.MediaResearchRankTrack.count({ where: { user_id: 'ben' } })) === 2);

  fake.close();
  done();
  process.exit();
})();
