// Customers tracking channels, and the outlier feed. Start the service with YOUTUBE_API_KEY=test-key-123 YOUTUBE_API_BASE=http://127.0.0.1:3994
// RESEARCH_DAILY_QUOTA=3000 RESEARCH_PUBLIC_DAILY_QUOTA=2000 RESEARCH_TRACK_LIMIT=2 on a fresh database (the test opens the database itself).
const http = require('http');
const { token, call, expect, check, done } = require('./lib');

const KEY = 'test-key-123';
const RIVAL = `UC${'r'.repeat(22)}`;
const OTHER = `UC${'o'.repeat(22)}`;
const THIRD = `UC${'t'.repeat(22)}`;
const day = 86_400_000;
const shortsAsked = [];
const fake = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const send = (body) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (url.searchParams.get('key') !== KEY) { res.writeHead(403); return res.end('{}'); }
  const path = url.pathname.slice(1);
  const channels = { '@rival_channel': RIVAL, '@other_channel': OTHER, '@third_channel': THIRD };
  const video = (id, views, ago) => ({ id, snippet: { title: `Video ${id} about budgeting`, description: '', channelId: 'UCsmall', channelTitle: 'Tiny', publishedAt: new Date(Date.now() - ago * day).toISOString(), tags: ['budget'] }, statistics: { viewCount: String(views) }, contentDetails: { duration: 'PT10M' } });
  if (path === 'channels') {
    if (url.searchParams.get('part') === 'statistics') return send({ items: [{ id: 'UCsmall', statistics: { subscriberCount: '5000' } }] });
    const id = channels[url.searchParams.get('forHandle')] || [RIVAL, OTHER, THIRD].find((c) => c === url.searchParams.get('id'));
    return send({ items: id ? [{ id, snippet: { title: `Channel ${id.slice(2, 5)}`, customUrl: '@x', country: 'US' }, statistics: { subscriberCount: '9000', viewCount: '500000', videoCount: '3' }, contentDetails: { relatedPlaylists: { uploads: `UU${id}` } } }] : [] });
  }
  if (path === 'playlistItems') return send({ items: [{ contentDetails: { videoId: 'r1' } }, { contentDetails: { videoId: 'r2' } }] });
  if (path === 'search' && url.searchParams.get('videoDuration') === 'short') { shortsAsked.push(url.searchParams.get('q')); return send({ items: [{ id: { videoId: 's1' } }, { id: { videoId: 's2' } }, { id: { videoId: 's3' } }] }); }
  if (path === 'search') return send({ items: [{ id: { videoId: 'a1' } }, { id: { videoId: 'a2' } }] });
  if (path === 'videos' && url.searchParams.get('id').startsWith('s')) return send({ items: [{ ...video('s1', 40000, 2), contentDetails: { duration: 'PT30S' } }, { ...video('s2', 900000, 3), contentDetails: { duration: 'PT5M' } }, { ...video('s3', 2500, 4), contentDetails: { duration: 'PT55S' } }] });
  if (path === 'videos') return send({ items: url.searchParams.get('id').startsWith('a') ? [video('a1', 50000, 3), video('a2', 20000, 5)] : [video('r1', 30000, 4), video('r2', 12000, 9)] });
  res.writeHead(404); res.end('{}');
});

(async () => {
  await new Promise((ok) => fake.listen(3994, '127.0.0.1', ok));
  const db = require('../models');
  await db.MediaResearchSetting.upsert({ key: 'trial_days', value: 0 }); // the Free plan's limits are what these checks are about
  const base = '/media/me/research';
  const anna = token('anna'); const ben = token('ben'); const carl = token('carl', ['member'], { email_verified: false });

  expect('no sign-in', await call(null, 'GET', `${base}/tracked`), 401);
  expect('unverified cannot add', await call(carl, 'POST', `${base}/tracked`, { input: '@rival_channel' }), 403);
  expect('a video link is refused', await call(anna, 'POST', `${base}/tracked`, { input: 'https://www.youtube.com/watch?v=abc' }), 400);
  expect('an unknown channel', await call(anna, 'POST', `${base}/tracked`, { input: '@nobody_here' }), 404);

  const added = expect('add', await call(anna, 'POST', `${base}/tracked`, { input: '@rival_channel' }), 201);
  check('numbers are shown, revenue is not', added.uploads_30d === 2 && added.typical_views > 0 && !('revenue' in added));
  const again = expect('add again', await call(anna, 'POST', `${base}/tracked`, { input: RIVAL }), 200);
  check('the same channel is one tracked channel', again.id === added.id);

  // Two users tracking one channel share its data: one channel row and one snapshot.
  expect('ben tracks the same channel', await call(ben, 'POST', `${base}/tracked`, { input: '@rival_channel' }), 201);
  check('one shared channel and one shared snapshot', (await db.MediaResearchChannel.count({ where: { youtube_id: RIVAL } })) === 1 && (await db.MediaResearchSnapshot.count({ where: { channel_id: added.id } })) === 1);

  // The limit is 2 and is per person.
  expect('second channel', await call(anna, 'POST', `${base}/tracked`, { input: '@other_channel' }), 201);
  const over = await call(anna, 'POST', `${base}/tracked`, { input: '@third_channel' });
  expect('over the limit', over, 409);
  check('says how many are allowed', /up to 2/.test(over.error?.message ?? ''));
  const list = expect('list', await call(anna, 'GET', `${base}/tracked`), 200);
  check('own list only, with the limit', list.items.length === 2 && list.limit === 2);
  check('the other user sees only theirs', expect('ben list', await call(ben, 'GET', `${base}/tracked`), 200).items.length === 1);

  // Detail, and privacy between users.
  const other = list.items.find((c) => c.youtube_id === OTHER);
  const detail = expect('detail', await call(anna, 'GET', `${base}/tracked/${added.id}`), 200);
  check('detail has a content map and history, no revenue', detail.content_map.videos === 2 && detail.history.length === 1 && !('revenue' in detail));
  expect('ben cannot open anna\'s other channel', await call(ben, 'GET', `${base}/tracked/${other.id}`), 404);
  expect('ben cannot remove it either', await call(ben, 'POST', `${base}/tracked/${other.id}/remove`, {}), 404);

  // Removing only removes the caller's link.
  expect('remove', await call(anna, 'POST', `${base}/tracked/${added.id}/remove`, {}), 200);
  check('gone for anna, still tracked by ben', expect('anna list', await call(anna, 'GET', `${base}/tracked`), 200).items.length === 1 && expect('ben list again', await call(ben, 'GET', `${base}/tracked`), 200).items.length === 1);

  // The outlier feed repeats what searches already found, and spends nothing itself.
  expect('a bad region', await call(null, 'GET', '/media/public/research/outliers?region=USA'), 400);
  expect('nothing yet', await call(null, 'GET', '/media/public/research/outliers?region=US'), 200);
  const saved = expect('save a keyword', await call(anna, 'POST', `${base}/saved`, { q: 'budgeting', region: 'US', language: 'en' }), 201);
  expect('check it (one search)', await call(anna, 'POST', `${base}/saved/${saved.id}/check`, {}), 200);
  const feed = expect('outliers', await call(null, 'GET', '/media/public/research/outliers?region=US'), 200);
  check('the winning small-channel video is in the feed', feed.items.some((i) => i.id === 'a1' && i.times_channel_size >= 3 && i.keyword === 'budgeting'));
  check('other countries have none', expect('other region', await call(null, 'GET', '/media/public/research/outliers?region=IN'), 200).items.length === 0);

  // Proven thumbnails: the same saved results, narrowed to a topic.
  const proven = expect('proven', await call(null, 'GET', '/media/public/research/proven?region=US&q=budgeting'), 200);
  check('only videos that outperformed, with what proves it', proven.items.length > 0 && proven.items.every((i) => i.times_channel_size >= 3 && i.subs < 100000 && i.views >= 5000));
  check('every word of the topic must match', expect('unrelated', await call(null, 'GET', '/media/public/research/proven?region=US&q=budgeting%20aquarium'), 200).items.length === 0);
  check('a shorter spelling matches the longer word', expect('stem', await call(null, 'GET', '/media/public/research/proven?region=US&q=budget'), 200).items.length === proven.items.length);
  check('per country', expect('proven elsewhere', await call(null, 'GET', '/media/public/research/proven?region=IN&q=budgeting'), 200).items.length === 0);
  expect('an empty topic', await call(null, 'GET', '/media/public/research/proven?region=US&q=the'), 400);

  // Shorts research: its own search, only real Shorts, no long-video score, and saved separately from the keyword answer.
  const sh = expect('shorts', await call(null, 'GET', '/media/public/research/shorts?q=Budget%20Tips&region=US'), 200);
  check('asks YouTube for short videos once', shortsAsked.length === 1 && shortsAsked[0] === 'budget tips');
  check('the 5 minute video is not a Short, the rest are numbered again', sh.mode === 'shorts' && sh.ranking.map((v) => v.id).join() === 's1,s3' && sh.ranking.map((v) => v.rank).join() === '1,2');
  check('thin sample is not called an opening', sh.reading.sample === 2 && sh.reading.enough === false && sh.reading.opening === 'thin' && /too few/.test(sh.reading.note));
  check('no long-video score and a heatmap that refuses a thin sample', !('score' in sh) && !('verdict' in sh) && sh.heatmap.shorts.enough === false);
  check('saved on its own: the same words again do not ask YouTube', expect('again', await call(null, 'GET', '/media/public/research/shorts?q=%20budget%20%20tips'), 200).cached === true && shortsAsked.length === 1);
  expect('a bad keyword', await call(null, 'GET', '/media/public/research/shorts?q=%3Cb%3E'), 400);
  check('a keyword search is a separate answer', expect('keyword', await call(null, 'GET', '/media/public/research/explore?q=budget%20tips&region=US'), 200).cached === false);

  // Deleting all research data removes the tracking too.
  expect('erase', await call(anna, 'POST', `${base}/erase`, {}), 200);
  check('tracking links are deleted with it', (await db.MediaResearchUserTrack.count({ where: { user_id: 'anna' } })) === 0);

  fake.close();
  await db.sequelize.close();
  done();
})();
