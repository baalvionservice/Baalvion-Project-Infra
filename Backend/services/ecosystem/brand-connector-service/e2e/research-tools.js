// Keyword tracking history and the topic gap. Start the service with TRUST_PROXY_HOPS=2 on a fresh database with migrations 001-026.
const { token, call, expect, check, done } = require('./lib');

(async () => {
  const db = require('../models');
  const me = '/media/me/research';
  await db.MediaResearchSetting.upsert({ key: 'trial_days', value: 0 });
  const kim = token('kim'); const lee = token('lee');
  const at = (d) => new Date(Date.now() - d * 86400000);

  expect('tracking needs sign-in', await call(null, 'GET', `${me}/tracking`), 401);
  expect('gap needs sign-in', await call(null, 'GET', `${me}/gap`), 401);
  const none = expect('empty tracking', await call(kim, 'GET', `${me}/tracking`), 200);
  check('empty: no keywords', none.keywords.length === 0 && none.days === 90);
  const g0 = expect('empty gap', await call(kim, 'GET', `${me}/gap`), 200);
  check('empty gap says nothing is tracked', g0.channels === 0 && g0.items.length === 0);

  const a = await db.MediaResearchSaved.create({ user_id: 'kim', q: 'budget travel', region: 'IN', language: 'en' });
  const b = await db.MediaResearchSaved.create({ user_id: 'kim', q: 'street food', region: 'GB', language: 'en' });
  await db.MediaResearchSaved.create({ user_id: 'lee', q: 'private idea', region: 'US', language: 'en' });
  await db.MediaResearchSavedCheck.bulkCreate([
    { saved_id: a.id, checked_at: at(40), score: 30, small_wins: 1, median_views: 100 }, { saved_id: a.id, checked_at: at(10), score: 50, small_wins: 2, median_views: 100 },
    { saved_id: a.id, checked_at: at(10), score: 55, small_wins: 2, median_views: 100 }, { saved_id: a.id, checked_at: at(400), score: 5, small_wins: 0, median_views: 1 },
    { saved_id: b.id, checked_at: at(3), score: 44, small_wins: 1, median_views: 100 },
  ]);
  const t = expect('tracking', await call(kim, 'GET', `${me}/tracking?days=90`), 200);
  const k = t.keywords.find((x) => x.q === 'budget travel');
  check('one point per day, last check of the day wins', k.points.length === 2 && k.points[1].score === 55);
  check('old checks outside the range are left out', !k.points.some((p) => p.score === 5));
  check('change is first to last in range', k.change === 25 && k.latest === 55);
  check('single check has no change', t.keywords.find((x) => x.q === 'street food').change === null);
  check('regions listed', t.regions.sort().join() === 'GB,IN');
  check('region filter', (await call(kim, 'GET', `${me}/tracking?region=gb`)).data.keywords.length === 1);
  check('bad range falls back', (await call(kim, 'GET', `${me}/tracking?days=7`)).data.days === 90);
  check('nothing leaks across users', (await call(lee, 'GET', `${me}/tracking`)).data.keywords.every((x) => x.q === 'private idea'));

  // Gap: two tracked competitors, tags overlap with a saved keyword.
  const c1 = await db.MediaResearchChannel.create({ youtube_id: 'UCgap1', title: 'Rival One', added_by: 'x' });
  const c2 = await db.MediaResearchChannel.create({ youtube_id: 'UCgap2', title: 'Rival Two', added_by: 'x' });
  await db.MediaResearchUserTrack.bulkCreate([{ user_id: 'kim', channel_id: c1.id }, { user_id: 'kim', channel_id: c2.id }]);
  const vid = (id, tags, views) => ({ id, title: id, published: at(5).toISOString(), seconds: 600, views, likes: 0, comments: 0, tags });
  await db.MediaResearchSnapshot.create({ channel_id: c1.id, taken_at: at(1), subs: 1000, views: 5000, videos: 10, recent: [vid('a', ['Budget Travel', 'hostel hacks', 'packing list'], 1000), vid('b', ['hostel hacks'], 3000)] });
  await db.MediaResearchSnapshot.create({ channel_id: c2.id, taken_at: at(1), subs: 2000, views: 9000, videos: 20, recent: [vid('c', ['hostel hacks', 'solo trip', 'x'], 500)] });
  const g = expect('gap', await call(kim, 'GET', `${me}/gap`), 200);
  check('counts channels and videos', g.channels === 2 && g.videos === 3);
  check('says how old the oldest snapshot is', typeof g.as_of === 'string' && Math.abs(new Date(g.as_of).getTime() - at(1).getTime()) < 60000);
  check('a term already in your saved keywords is left out', !g.items.some((i) => i.term === 'budget travel'));
  check('too-short tags are ignored', !g.items.some((i) => i.term === 'x'));
  const hh = g.items.find((i) => i.term === 'hostel hacks');
  check('most widely used term first, with counts', g.items[0].term === 'hostel hacks' && hh.channels === 2 && hh.videos === 3 && hh.avg_views === 1500);
  check('another user sees nothing of this', (await call(lee, 'GET', `${me}/gap`)).data.channels === 0);
  done();
  process.exit();
})();
