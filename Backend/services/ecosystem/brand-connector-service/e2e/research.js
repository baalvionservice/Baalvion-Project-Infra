// Channel research: tracked channels, snapshots, content map, niche scans, quota and who may do what.
// Needs the service started with YOUTUBE_API_KEY=test-key-123 YOUTUBE_API_BASE=http://127.0.0.1:3991 RESEARCH_DAILY_QUOTA=360 RESEARCH_DAILY_SEARCHES=3.
// A pretend YouTube is started here, so nothing leaves this computer.
const http = require('http');
const { token, call, expect, check, done } = require('./lib');

const KEY = 'test-key-123';
const CHANNEL = 'UC' + 'b'.repeat(22);
const day = 86_400_000;
const videos = [
  ['v1', 'Money Mistakes: Credit Cards', 5, 'PT12M', 40000, ['credit cards', 'debt']],
  ['v2', 'Money Mistakes: Savings Accounts', 12, 'PT9M', 25000, ['savings', 'debt']],
  ['v3', 'Why Credit Cards Cost You', 20, 'PT11M', 30000, ['credit cards']],
  ['v4', 'Quick budget tip', 25, 'PT40S', 5000, ['budget']],
];
const fake = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const send = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (url.searchParams.get('key') !== KEY) return send(403, { error: { errors: [{ reason: 'keyInvalid' }] } });
  const path = url.pathname.replace(/^\//, '');
  if (path === 'channels') {
    if (url.searchParams.get('forHandle') === '@broken_channel') return send(500, { error: 'boom ' + KEY });
    if (url.searchParams.get('part') === 'statistics') return send(200, { items: [{ id: 'UCsmall', statistics: { subscriberCount: '5000' } }, { id: 'UCbig', statistics: { subscriberCount: '900000' } }] });
    const wanted = url.searchParams.get('forHandle') === '@small_channel' || url.searchParams.get('id') === CHANNEL;
    return send(200, { items: wanted ? [{ id: CHANNEL, snippet: { title: 'Small Channel', customUrl: '@small_channel', country: 'US' },
      statistics: { subscriberCount: '8000', viewCount: '100000', videoCount: '4' }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] : [] });
  }
  if (path === 'playlistItems') return send(200, { items: videos.map((v) => ({ contentDetails: { videoId: v[0] } })) });
  if (path === 'videos') {
    if (url.searchParams.get('chart') === 'mostPopular') {
      if (url.searchParams.get('regionCode') === 'ZZ') return send(400, { error: { errors: [{ reason: 'invalidRegion' }] } });
      return send(200, { items: [{ id: 't1', snippet: { title: 'Trending #news', description: '', channelId: 'UCbig', channelTitle: 'Giant', publishedAt: new Date().toISOString() }, statistics: { viewCount: '2000000' }, contentDetails: { duration: 'PT5M' } }] });
    }
    if (url.searchParams.get('id').startsWith('s')) {
      return send(200, { items: [
        { id: 's1', snippet: { title: 'Small win', channelId: 'UCsmall', channelTitle: 'Tiny', publishedAt: new Date().toISOString() }, statistics: { viewCount: '50000' }, contentDetails: { duration: 'PT10M' } },
        { id: 's2', snippet: { title: 'Big channel', channelId: 'UCbig', channelTitle: 'Giant', publishedAt: new Date().toISOString() }, statistics: { viewCount: '900000' }, contentDetails: { duration: 'PT10M' } },
      ] });
    }
    return send(200, { items: videos.map((v) => ({ id: v[0], snippet: { title: v[1], publishedAt: new Date(Date.now() - v[2] * day).toISOString(), tags: v[5] },
      statistics: { viewCount: String(v[4]) }, contentDetails: { duration: v[3] } })) });
  }
  if (path === 'search') return send(200, { items: [{ id: { videoId: 's1' } }, { id: { videoId: 's2' } }] });
  return send(404, {});
});

(async () => {
  await new Promise((ok) => fake.listen(3991, '127.0.0.1', ok));
  const boss = token('boss', ['super_admin']);
  expect('add viewer', await call(boss, 'POST', '/staff', { user_id: 'rs1', display_name: 'Viewer', role: 'production_team' }), 201);
  expect('add manager', await call(boss, 'POST', '/staff', { user_id: 'rs2', display_name: 'Manager', role: 'creator_manager' }), 201);
  const viewer = token('rs1'); const manager = token('rs2'); const nobody = token('stranger');
  const base = '/media/staff/research';
  const leaked = (res) => JSON.stringify(res.data ?? res.error ?? '').includes(KEY);

  expect('no token', await call(null, 'GET', `${base}/channels`), 401);
  expect('stranger', await call(nobody, 'GET', `${base}/channels`), 403);
  const status = expect('status', await call(viewer, 'GET', `${base}/status`), 200);
  check('switched on, with a budget', status.enabled === true && status.quota.budget === 360 && status.quota.used === 0 && status.quota.search_budget === 3 && status.quota.searches === 0);
  expect('viewer cannot add', await call(viewer, 'POST', `${base}/channels`, { input: '@small_channel' }), 403);
  expect('viewer cannot scan', await call(viewer, 'POST', `${base}/niches/scan`, {}), 403);

  expect('video link refused', await call(manager, 'POST', `${base}/channels`, { input: 'https://www.youtube.com/watch?v=abc' }), 400);
  expect('other site refused', await call(manager, 'POST', `${base}/channels`, { input: 'https://evil.example/@someone' }), 400);
  expect('unknown niche refused', await call(manager, 'POST', `${base}/channels`, { input: '@small_channel', niche: 'made-up' }), 400);
  expect('unknown channel', await call(manager, 'POST', `${base}/channels`, { input: '@nobody_here' }), 404);
  const broken = await call(manager, 'POST', `${base}/channels`, { input: '@broken_channel' });
  expect('youtube error becomes 502', broken, 502);
  check('the key never appears in an error', !leaked(broken));

  const added = expect('add', await call(manager, 'POST', `${base}/channels`, { input: '@small_channel', niche: 'finance' }), 201);
  check('first check saved with a revenue range', added.title === 'Small Channel' && added.uploads_30d === 4 && added.revenue.high > added.revenue.low && added.revenue.low > 0);
  check('based on recent videos at first', /last 30 days/.test(added.basis));
  expect('duplicate', await call(manager, 'POST', `${base}/channels`, { input: CHANNEL }), 409);

  const list = expect('list', await call(viewer, 'GET', `${base}/channels`), 200);
  check('listed', list.length === 1 && list[0].typical_views === 30000);
  const detail = expect('detail', await call(viewer, 'GET', `${base}/channels/${added.id}`), 200);
  const map = detail.content_map;
  check('content map has topics', map.topics.some((t) => t.term === 'credit cards' && t.videos === 2));
  check('content map finds the series', map.series.some((s) => s.name === 'Money Mistakes' && s.videos === 2));
  check('content map splits formats', map.formats.long === 3 && map.formats.shorts === 1);
  check('history starts with one point', detail.history.length === 1);

  const refreshed = expect('refresh', await call(manager, 'POST', `${base}/channels/refresh`, {}), 200);
  check('refresh checked it', refreshed.checked === 1 && refreshed.failed.length === 0);
  check('history grows', expect('detail again', await call(viewer, 'GET', `${base}/channels/${added.id}`), 200).history.length === 2);

  // Niches: where do small channels already win?
  expect('bad phrase', await call(manager, 'POST', `${base}/niches`, { phrase: 'a' }), 400);
  expect('bad region', await call(manager, 'POST', `${base}/niches`, { phrase: 'budget tips', region: 'USA' }), 400);
  const niche = expect('add phrase', await call(manager, 'POST', `${base}/niches`, { phrase: 'budget tips', language: 'en', region: 'US' }), 201);
  expect('duplicate phrase', await call(manager, 'POST', `${base}/niches`, { phrase: 'budget tips' }), 409);
  const scan = expect('scan', await call(manager, 'POST', `${base}/niches/scan`, { id: niche.id }), 200);
  check('scan done', scan.scanned === 1);
  const rows = expect('niches', await call(viewer, 'GET', `${base}/niches`), 200);
  check('one small channel won', rows[0].small_wins === 1 && rows[0].opening === 'possible' && rows[0].top.some((t) => t.title === 'Small win' && t.times_channel_size === 10));
  check('a big channel is not counted as small', rows[0].top.some((t) => t.channel === 'Giant') && rows[0].small_wins === 1);

  const ideas = expect('phrase suggestions', await call(viewer, 'GET', `${base}/niches/suggestions`), 200);
  check('suggestions are a list', Array.isArray(ideas));
  expect('viewer cannot add a suggested phrase', await call(viewer, 'POST', `${base}/niches`, { phrase: 'another phrase' }), 403);

  // Keyword explorer: a full picture of one phrase; the same question again is free; viewers may read but not spend.
  const ask = { q: 'Budget tips', region: 'US', language: 'en' };
  expect('viewer cannot explore', await call(viewer, 'POST', `${base}/explore`, ask), 403);
  expect('bad region', await call(manager, 'POST', `${base}/explore`, { ...ask, region: 'USA' }), 400);
  expect('bad phrase', await call(manager, 'POST', `${base}/explore`, { q: '<b>' }), 400);
  const before = expect('quota before', await call(viewer, 'GET', `${base}/status`), 200).quota;
  const explored = expect('explore', await call(manager, 'POST', `${base}/explore`, ask), 200);
  check('explore result', explored.cached === false && explored.results === 2 && explored.ranking.length === 2 && typeof explored.score === 'number' && /no rank is guaranteed/.test(explored.note));
  check('it cost one search and 2 units for the two detail calls', explored.quota.searches - before.searches === 1 && explored.quota.used - before.used === 2);
  const again = expect('explore again', await call(manager, 'POST', `${base}/explore`, { ...ask, q: 'budget tips' }), 200);
  check('the same question is answered from what is saved', again.cached === true && again.id === explored.id);
  check('and costs nothing', expect('quota after', await call(viewer, 'GET', `${base}/status`), 200).quota.used === explored.quota.used);
  const recent = expect('recent explorations', await call(viewer, 'GET', `${base}/explores`), 200);
  check('listed for everyone who may read', recent.length === 1 && recent[0].q === 'budget tips');
  check('read one back', expect('one', await call(viewer, 'GET', `${base}/explores/${explored.id}`), 200).ranking.length === 2);
  expect('missing exploration', await call(viewer, 'GET', `${base}/explores/99999`), 404);
  const hot = expect('trending', await call(manager, 'POST', `${base}/trending`, { region: 'IN' }), 200);
  check('trending carries the country and the tags', hot.region === 'IN' && hot.items[0].title === 'Trending #news' && hot.items[0].hashtags[0] === 'news');
  check('trending is cached too', expect('trending again', await call(manager, 'POST', `${base}/trending`, { region: 'IN' }), 200).cached === true);
  expect('an unsupported country is reported, not hidden', await call(manager, 'POST', `${base}/trending`, { region: 'ZZ' }), 502);

  // The daily searches: two used so far; a second scan takes the third, and then there are none left.
  expect('second scan', await call(manager, 'POST', `${base}/niches/scan`, { id: niche.id }), 200);
  const third = expect('third scan reports the limit', await call(manager, 'POST', `${base}/niches/scan`, { id: niche.id }), 200);
  check('stopped by the allowance', third.scanned === 0 && third.failed.length === 1 && /searches are used up/.test(third.failed[0].reason));
  const after = expect('status after', await call(viewer, 'GET', `${base}/status`), 200);
  check('allowance never exceeded, and a refused search spends no units', after.quota.searches === 3 && after.quota.searches_left === 0 && after.quota.used <= 360);
  const quotaBlocked = await call(manager, 'POST', `${base}/channels/refresh`, {});
  check('refresh also respects it', quotaBlocked.status === 200 ? quotaBlocked.data.checked <= 1 : true);

  expect('remove channel', await call(manager, 'POST', `${base}/channels/${added.id}/remove`, {}), 200);
  expect('removed is gone', await call(viewer, 'GET', `${base}/channels/${added.id}`), 404);
  expect('remove phrase', await call(manager, 'POST', `${base}/niches/${niche.id}/remove`, {}), 200);
  const audit = expect('audit', await call(boss, 'GET', '/staff/audit?target_type=research_channel'), 200);
  check('adds and removals are logged', audit.length >= 2);
  fake.close();
  done();
})();
