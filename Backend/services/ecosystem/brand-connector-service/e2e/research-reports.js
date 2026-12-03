// Saved reports and top videos. Start the service with TRUST_PROXY_HOPS=2 on a fresh database with migrations 001-030.
const { token, call, expect, check, done } = require('./lib');

(async () => {
  const db = require('../models');
  const me = '/media/me/research';
  await db.MediaResearchSetting.upsert({ key: 'trial_days', value: 0 });
  const ann = token('ann'); const ben = token('ben');
  const at = (d) => new Date(Date.now() - d * 86400000);

  expect('list needs sign-in', await call(null, 'GET', `${me}/reports`), 401);
  expect('top videos needs sign-in', await call(null, 'GET', `${me}/top-videos`), 401);
  const empty = expect('empty list', await call(ann, 'GET', `${me}/reports`), 200);
  check('free limit 3, nothing saved, catalog offered', empty.limit === 3 && empty.items.length === 0 && empty.widgets.includes('kpis') && !!empty.templates.keyword_progress);

  const made = expect('create from template', await call(ann, 'POST', `${me}/reports`, { name: 'Weekly', template: 'keyword_progress' }), 201);
  check('template widgets copied', made.widgets.join() === 'kpis,keyword_trend,keyword_table');
  const own = expect('create from scratch', await call(ann, 'POST', `${me}/reports`, { name: 'Mine', widgets: ['competitors', 'top_videos'] }), 201);
  expect('unknown widget refused', await call(ann, 'POST', `${me}/reports`, { name: 'x', widgets: ['revenue'] }), 400);
  expect('duplicate widget refused', await call(ann, 'POST', `${me}/reports`, { name: 'x', widgets: ['kpis', 'kpis'] }), 400);
  expect('extra field refused', await call(ann, 'POST', `${me}/reports`, { name: 'x', widgets: ['kpis'], user_id: 'ben' }), 400);
  expect('needs template or widgets', await call(ann, 'POST', `${me}/reports`, { name: 'x' }), 400);
  expect('empty name refused', await call(ann, 'POST', `${me}/reports`, { name: '  ', widgets: ['kpis'] }), 400);
  await call(ann, 'POST', `${me}/reports`, { name: 'Third', widgets: ['kpis'] });
  expect('free plan limit', await call(ann, 'POST', `${me}/reports`, { name: 'Fourth', widgets: ['kpis'] }), 403);

  const up = expect('rename and change widgets', await call(ann, 'POST', `${me}/reports/${own.id}`, { name: 'Renamed', widgets: ['kpis'] }), 200);
  check('updated', up.name === 'Renamed' && up.widgets.join() === 'kpis');

  // Ownership: ben cannot see, change or delete ann's report.
  check('ben sees none', (await call(ben, 'GET', `${me}/reports`)).data.items.length === 0);
  expect('ben cannot update', await call(ben, 'POST', `${me}/reports/${own.id}`, { name: 'hijack' }), 404);
  expect('ben cannot delete', await call(ben, 'POST', `${me}/reports/${own.id}/remove`, {}), 404);
  expect('delete', await call(ann, 'POST', `${me}/reports/${own.id}/remove`, {}), 200);
  expect('gone', await call(ann, 'POST', `${me}/reports/${own.id}/remove`, {}), 404);

  // Top videos from tracked channels' latest snapshot only.
  const none = expect('top videos with nothing tracked', await call(ann, 'GET', `${me}/top-videos`), 200);
  check('empty', none.channels === 0 && none.items.length === 0);
  const c1 = await db.MediaResearchChannel.create({ youtube_id: 'UCtv1', title: 'Rival A', added_by: 'x' });
  const c2 = await db.MediaResearchChannel.create({ youtube_id: 'UCtv2', title: 'Rival B', added_by: 'x' });
  await db.MediaResearchUserTrack.create({ user_id: 'ann', channel_id: c1.id });
  const v = (id, days, views) => ({ id, title: `Video ${id}`, published: at(days).toISOString(), seconds: 300, views, tags: [] });
  await db.MediaResearchSnapshot.create({ channel_id: c1.id, taken_at: at(3), subs: 10, views: 10, videos: 1, recent: [v('old', 5, 1) ] });
  await db.MediaResearchSnapshot.create({ channel_id: c1.id, taken_at: at(1), subs: 10, views: 10, videos: 3, recent: [v('a', 10, 5000), v('b', 20, 9000), v('ancient', 200, 99999)] });
  await db.MediaResearchSnapshot.create({ channel_id: c2.id, taken_at: at(1), subs: 10, views: 10, videos: 1, recent: [v('secret', 2, 123456)] });
  const tv = expect('top videos', await call(ann, 'GET', `${me}/top-videos?days=90`), 200);
  check('only the latest snapshot of tracked channels, in-range, best first', tv.items.map((i) => i.id).join() === 'b,a' && tv.channels === 1);
  check('views per day derived', tv.items[1].views_per_day === 500 && tv.items[0].channel === 'Rival A');
  check('untracked channel never appears', !tv.items.some((i) => i.id === 'secret'));
  check('range 365 includes the older video', (await call(ann, 'GET', `${me}/top-videos?days=365`)).data.items.some((i) => i.id === 'ancient'));
  check('ben sees nothing of this', (await call(ben, 'GET', `${me}/top-videos`)).data.items.length === 0);

  // Export and erase include saved reports.
  const ex = await call(ann, 'GET', `${me}/export`);
  const txt = Buffer.isBuffer(ex.data) ? ex.data.toString() : JSON.stringify(ex.data);
  check('export lists saved reports', ex.status === 200 && txt.includes('saved_reports') && txt.includes('Weekly'));
  expect('erase', await call(ann, 'POST', me + '/erase', {}), 200);
  check('erase removed saved reports', (await call(ann, 'GET', me + '/reports')).data.items.length === 0);
  done();
  process.exit();
})();
