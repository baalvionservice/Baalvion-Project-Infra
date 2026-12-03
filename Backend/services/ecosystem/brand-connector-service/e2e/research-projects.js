// Projects and the own-channel audit. Start the service with TRUST_PROXY_HOPS=2 on a fresh database with migrations 001-028.
const { token, call, expect, check, done } = require('./lib');

(async () => {
  const db = require('../models');
  const me = '/media/me/research';
  await db.MediaResearchSetting.upsert({ key: 'trial_days', value: 0 });
  const pat = token('pat'); const quin = token('quin');
  const day = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const at = (n) => new Date(Date.now() - n * 86400000);

  expect('list needs sign-in', await call(null, 'GET', `${me}/projects`), 401);
  expect('audit needs sign-in', await call(null, 'GET', `${me}/audit`), 401);
  const empty = expect('empty list', await call(pat, 'GET', `${me}/projects`), 200);
  check('free plan limit is 2 and list is empty', empty.limit === 2 && empty.items.length === 0);

  // Data owned by pat, and some owned by quin that pat must not be able to attach.
  const conn = await db.MediaResearchConnection.create({ user_id: 'pat', youtube_channel_id: 'UCpat', title: 'Pat Channel', token_enc: 'x' });
  const qConn = await db.MediaResearchConnection.create({ user_id: 'quin', youtube_channel_id: 'UCq', title: 'Quin Channel', token_enc: 'x' });
  const kw = await db.MediaResearchSaved.create({ user_id: 'pat', q: 'budget travel', region: 'IN', language: 'en' });
  const qKw = await db.MediaResearchSaved.create({ user_id: 'quin', q: 'secret idea', region: 'US', language: 'en' });
  await db.MediaResearchSavedCheck.bulkCreate([{ saved_id: kw.id, checked_at: at(5), score: 40, small_wins: 1, median_views: 100 }, { saved_id: kw.id, checked_at: at(1), score: 60, small_wins: 2, median_views: 100 }]);
  const rival = await db.MediaResearchChannel.create({ youtube_id: 'UCrival', title: 'Rival', added_by: 'x' });
  const other = await db.MediaResearchChannel.create({ youtube_id: 'UCother', title: 'Other', added_by: 'x' });
  await db.MediaResearchUserTrack.create({ user_id: 'pat', channel_id: rival.id });
  await db.MediaResearchSnapshot.create({ channel_id: rival.id, taken_at: at(1), subs: 5000, views: 90000, videos: 40, recent: [] });
  const ws = await db.MediaResearchWorkspace.create({ owner_id: 'pat', name: 'Pat WS' });
  await db.MediaResearchMember.create({ workspace_id: ws.id, user_id: 'pat', role: 'owner', display_name: 'Pat' });
  const qWs = await db.MediaResearchWorkspace.create({ owner_id: 'quin', name: 'Quin WS' });
  await db.MediaResearchMember.create({ workspace_id: qWs.id, user_id: 'quin', role: 'owner', display_name: 'Quin' });
  await db.MediaResearchContent.bulkCreate([{ workspace_id: ws.id, created_by: 'pat', title: 'a', status: 'idea' }, { workspace_id: ws.id, created_by: 'pat', title: 'b', status: 'idea' }, { workspace_id: ws.id, created_by: 'pat', title: 'c', status: 'published' }]);
  // Own analytics: 56 days, latest 28 doubled views, one net subscriber change.
  const rows = [];
  for (let i = 1; i <= 56; i += 1) rows.push({ connection_id: conn.id, day: day(i), views: i <= 28 ? 200 : 100, watch_minutes: i <= 28 ? 400 : 500, subs_gained: 3, subs_lost: 1 });
  await db.MediaResearchConnectionDay.bulkCreate(rows);

  // ---- create / validate ----
  expect('empty name refused', await call(pat, 'POST', `${me}/projects`, { name: '  ' }), 400);
  expect('unknown field refused', await call(pat, 'POST', `${me}/projects`, { name: 'x', admin: true }), 400);
  expect('someone else channel refused', await call(pat, 'POST', `${me}/projects`, { name: 'x', connection_id: qConn.id }), 404);
  expect('untracked channel refused', await call(pat, 'POST', `${me}/projects`, { name: 'x', channel_id: other.id }), 404);
  expect('someone else workspace refused', await call(pat, 'POST', `${me}/projects`, { name: 'x', workspace_id: qWs.id }), 404);
  const p = expect('create', await call(pat, 'POST', `${me}/projects`, { name: 'Travel channel', connection_id: conn.id, workspace_id: ws.id }), 201);
  expect('keyword attach', await call(pat, 'POST', `${me}/projects/${p.id}/items`, { kind: 'keyword', ref_id: kw.id }), 201);
  expect('keyword attach is idempotent', await call(pat, 'POST', `${me}/projects/${p.id}/items`, { kind: 'keyword', ref_id: kw.id }), 201);
  expect('someone else keyword refused', await call(pat, 'POST', `${me}/projects/${p.id}/items`, { kind: 'keyword', ref_id: qKw.id }), 404);
  expect('untracked competitor refused', await call(pat, 'POST', `${me}/projects/${p.id}/items`, { kind: 'competitor', ref_id: other.id }), 404);
  expect('bad kind refused', await call(pat, 'POST', `${me}/projects/${p.id}/items`, { kind: 'nope', ref_id: 1 }), 400);
  expect('competitor attach', await call(pat, 'POST', `${me}/projects/${p.id}/items`, { kind: 'competitor', ref_id: rival.id }), 201);

  // ---- detail KPIs come from the real stored numbers ----
  const d = expect('detail', await call(pat, 'GET', `${me}/projects/${p.id}`), 200);
  check('own channel views over 28 days', d.own_channel.kind === 'connected' && d.own_channel.views === 5600 && d.own_channel.previous_views === 2800 && d.own_channel.views_change === 100);
  check('net subscribers and watch hours', d.own_channel.subs_net === 56 && d.own_channel.watch_hours === 186.7);
  check('keyword score and average', d.keywords.items.length === 1 && d.keywords.items[0].score === 60 && d.keywords.items[0].previous === 40 && d.keywords.average === 60);
  check('competitor numbers, no revenue', d.competitors.length === 1 && d.competitors[0].subs === 5000 && !('revenue' in d.competitors[0]));
  check('workspace counts by status', d.workspace.items === 3 && d.workspace.by_status.idea === 2 && d.workspace.by_status.published === 1);
  const lst = expect('list', await call(pat, 'GET', `${me}/projects`), 200);
  check('list shows counts', lst.items[0].keywords === 1 && lst.items[0].competitors === 1 && lst.items[0].own_title === 'Pat Channel');

  // ---- privacy between people ----
  expect('other user cannot read', await call(quin, 'GET', `${me}/projects/${p.id}`), 404);
  expect('other user cannot rename', await call(quin, 'POST', `${me}/projects/${p.id}`, { name: 'x' }), 404);
  expect('other user cannot delete', await call(quin, 'POST', `${me}/projects/${p.id}/remove`, {}), 404);
  check('other user sees none', (await call(quin, 'GET', `${me}/projects`)).data.items.length === 0);

  // ---- update, detach, limits ----
  const r = expect('rename and clear workspace', await call(pat, 'POST', `${me}/projects/${p.id}`, { name: 'Renamed', workspace_id: null }), 200);
  check('renamed, workspace cleared', r.name === 'Renamed' && r.workspace_id === null && r.connection_id === conn.id);
  expect('remove item', await call(pat, 'POST', `${me}/projects/${p.id}/items/remove`, { kind: 'keyword', ref_id: kw.id }), 200);
  check('keyword detached', (await call(pat, 'GET', `${me}/projects/${p.id}`)).data.keywords.items.length === 0);
  expect('second project', await call(pat, 'POST', `${me}/projects`, { name: 'Second', channel_id: rival.id }), 201);
  const t = expect('third refused on free plan', await call(pat, 'POST', `${me}/projects`, { name: 'Third' }), 403);
  check('tracked channel as own channel works', (await call(pat, 'GET', `${me}/projects`)).data.items.length === 2);

  // ---- export and erase ----
  const exp = expect('export', await call(pat, 'GET', `${me}/export`), 200);
  check('export lists projects with their items', exp.projects.length === 2 && exp.projects.some((x) => x.items.some((i) => i.kind === 'competitor')));

  // ---- audit ----
  const none = expect('audit with nothing connected', await call(quin, 'GET', `${me}/audit`), 200);
  check('quin has one channel but no analytics: says so', none.selected.id === qConn.id && none.findings[0].id === 'no-data');
  const a = expect('audit', await call(pat, 'GET', `${me}/audit`), 200);
  const f = (id) => a.findings.find((x) => x.id === id);
  check('audit selects the first channel and states its basis', a.selected.id === conn.id && a.basis.analytics_days === 56 && a.basis.public_videos === 0);
  check('views trend: no change inside the latest 28 days is info', f('views-trend') === undefined || f('views-trend').tone === 'info');
  check('watch per view finding states minutes', /minutes per view/.test(f('watch-per-view').text));
  check('without public snapshot it says what is missing', f('public-missing') && !f('cadence'));
  expect('another person channel refused', await call(quin, 'GET', `${me}/audit?connection=${conn.id}`), 404);

  // With a public snapshot for the same channel, cadence and formats appear.
  const pub = await db.MediaResearchChannel.create({ youtube_id: 'UCpat', title: 'Pat Channel', added_by: 'x' });
  const vid = (id, n, seconds, views) => ({ id, title: id, published: at(n).toISOString(), seconds, views, tags: [] });
  await db.MediaResearchSnapshot.create({ channel_id: pub.id, taken_at: at(0), subs: 100, views: 1000, videos: 4, recent: [vid('a', 2, 30, 10), vid('b', 9, 600, 50), vid('c', 16, 700, 40), vid('d', 23, 20, 5)] });
  const b = expect('audit with public data', await call(pat, 'GET', `${me}/audit`), 200);
  const g = (id) => b.findings.find((x) => x.id === id);
  check('cadence from real upload dates', g('cadence') && /7 days/.test(g('cadence').text) && g('cadence').tone === 'good');
  check('formats counted', /2 Shorts and 2 long/.test(g('formats').text) && !g('public-missing') && b.basis.public_videos === 4);

  // A falling channel gets a warning.
  const sad = await db.MediaResearchConnection.create({ user_id: 'pat', youtube_channel_id: 'UCsad', title: 'Falling', token_enc: 'x' });
  const sr = [];
  for (let i = 1; i <= 28; i += 1) sr.push({ connection_id: sad.id, day: day(i), views: i <= 14 ? 10 : 100, watch_minutes: 20, subs_gained: 0, subs_lost: 2 });
  await db.MediaResearchConnectionDay.bulkCreate(sr);
  const w = expect('audit falling channel', await call(pat, 'GET', `${me}/audit?connection=${sad.id}`), 200);
  const h = (id) => w.findings.find((x) => x.id === id);
  check('views fall warned with numbers', h('views-trend').tone === 'warn' && /-90%/.test(h('views-trend').text));
  check('net subscriber loss warned', h('subs-trend').tone === 'warn');
  const few = await db.MediaResearchConnection.create({ user_id: 'pat', youtube_channel_id: 'UCnew', title: 'New', token_enc: 'x' });
  await db.MediaResearchConnectionDay.bulkCreate([1, 2, 3].map((i) => ({ connection_id: few.id, day: day(i), views: 5, watch_minutes: 5, subs_gained: 0, subs_lost: 0 })));
  check('too little data is said, not guessed', (await call(pat, 'GET', `${me}/audit?connection=${few.id}`)).data.findings.some((x) => x.id === 'little-data'));

  // ---- delete and erase ----
  expect('delete', await call(pat, 'POST', `${me}/projects/${p.id}/remove`, {}), 200);
  expect('deleted is gone', await call(pat, 'GET', `${me}/projects/${p.id}`), 404);
  expect('erase', await call(pat, 'POST', `${me}/erase`, {}), 200);
  check('erase removes projects and items', (await db.MediaResearchProject.count({ where: { user_id: 'pat' } })) === 0 && (await db.MediaResearchProjectItem.count()) === 0);
  done();
  process.exit();
})();
