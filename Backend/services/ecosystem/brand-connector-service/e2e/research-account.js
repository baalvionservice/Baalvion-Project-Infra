// Signed-in users' saved keywords: sign-in required, each user sees only their own, history, limits, deletion.
// Start the service with YOUTUBE_API_KEY=test-key-123 YOUTUBE_API_BASE=http://127.0.0.1:3993 RESEARCH_DAILY_QUOTA=2000
// RESEARCH_PUBLIC_DAILY_QUOTA=1000 RESEARCH_SAVED_LIMIT=3 on a fresh database. A pretend YouTube is started here.
const http = require('http');
const { token, call, expect, check, done } = require('./lib');

const KEY = 'test-key-123';
let views = 50000;
let views2 = 20000;
const fake = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const send = (body) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (url.searchParams.get('key') !== KEY) { res.writeHead(403); return res.end('{}'); }
  const path = url.pathname.slice(1);
  const video = (id, v) => ({ id, snippet: { title: `Video ${id}`, description: '', channelId: 'UCsmall', channelTitle: 'Tiny', publishedAt: new Date().toISOString(), tags: ['budget'] }, statistics: { viewCount: String(v) }, contentDetails: { duration: 'PT10M' } });
  if (path === 'search') return send({ items: [{ id: { videoId: 'a1' } }, { id: { videoId: 'a2' } }] });
  if (path === 'channels') return send({ items: [{ id: 'UCsmall', statistics: { subscriberCount: '5000' } }] });
  if (path === 'videos') return send({ items: [video('a1', views), video('a2', views2)] });
  res.writeHead(404); res.end('{}');
});

(async () => {
  // These checks are about the Free plan limit; the new-account trial (research-growth.js) would lift it.
  await require('../models').MediaResearchSetting.upsert({ key: 'trial_days', value: 0 });
  await new Promise((ok) => fake.listen(3993, '127.0.0.1', ok));
  const base = '/media/me/research';
  const anna = token('anna'); const ben = token('ben');
  const keyword = { q: 'Budget  Tips', region: 'US', language: 'en' };

  expect('no sign-in', await call(null, 'GET', `${base}/saved`), 401);
  expect('no sign-in to save', await call(null, 'POST', `${base}/saved`, keyword), 401);

  // An account whose email is not verified yet may look but not spend the shared allowance.
  const carl = token('carl', ['member'], { email_verified: false });
  expect('unverified may list', await call(carl, 'GET', `${base}/saved`), 200);
  const unverified = await call(carl, 'POST', `${base}/saved`, keyword);
  expect('unverified cannot save', unverified, 403);
  check('and is told to verify', /verify your email/i.test(unverified.error?.message ?? '') && unverified.error?.code === 'EMAIL_NOT_VERIFIED');
  expect('unverified cannot check', await call(carl, 'POST', `${base}/saved/1/check`, {}), 403);

  // Saving never spends YouTube units, and says nothing about a score until a check has happened.
  const saved = expect('save', await call(anna, 'POST', `${base}/saved`, keyword), 201);
  check('saved without a score yet', saved.q === 'budget tips' && saved.score === null && saved.change === null);
  const again = expect('save again', await call(anna, 'POST', `${base}/saved`, { ...keyword, q: 'budget tips' }), 200);
  check('the same words are one saved keyword', again.id === saved.id);
  expect('bad keyword', await call(anna, 'POST', `${base}/saved`, { q: '<b>' }), 400);

  // A check spends the public share once, then adds a history point.
  const checked = expect('check', await call(anna, 'POST', `${base}/saved/${saved.id}/check`, {}), 200);
  check('first check gives a score', typeof checked.score === 'number' && checked.change === null && checked.cached === false);
  const second = expect('check again', await call(anna, 'POST', `${base}/saved/${saved.id}/check`, {}), 200);
  check('the same saved answer is not a new history point', second.cached === true && second.change === null);

  // A day later (here: after the saved answer is forgotten) the score can move, and the change is reported.
  const db = require('../models');
  await db.MediaResearchExplore.destroy({ where: {} });
  views = 90;
  views2 = 90;
  const moved = expect('check after the answer changed', await call(anna, 'POST', `${base}/saved/${saved.id}/check`, {}), 200);
  check('a change is reported', typeof moved.change === 'number' && moved.change !== 0);
  const detail = expect('history', await call(anna, 'GET', `${base}/saved/${saved.id}`), 200);
  check('the saved keyword carries the date it was saved', !Number.isNaN(Date.parse(detail.created_at)));
  check('two history points, oldest first', detail.history.length === 2 && new Date(detail.history[0].at) < new Date(detail.history[1].at));

  // Privacy between users.
  check('another user sees none of it', expect('ben list', await call(ben, 'GET', `${base}/saved`), 200).items.length === 0);
  expect('ben cannot read it', await call(ben, 'GET', `${base}/saved/${saved.id}`), 404);
  expect('ben cannot check it', await call(ben, 'POST', `${base}/saved/${saved.id}/check`, {}), 404);
  expect('ben cannot remove it', await call(ben, 'POST', `${base}/saved/${saved.id}/remove`, {}), 404);
  check('and it is still there for anna', expect('anna list', await call(anna, 'GET', `${base}/saved`), 200).items.length === 1);

  // Limit of 3 saved keywords.
  expect('second saved', await call(anna, 'POST', `${base}/saved`, { q: 'meal prep', region: 'GB', language: 'en' }), 201);
  expect('third saved', await call(anna, 'POST', `${base}/saved`, { q: 'passkeys', region: 'US', language: 'en' }), 201);
  const over = await call(anna, 'POST', `${base}/saved`, { q: 'one too many', region: 'US', language: 'en' });
  expect('over the limit', over, 409);
  check('says how many are allowed', /up to 3/.test(over.error?.message ?? ''));
  const listed = expect('list', await call(anna, 'GET', `${base}/saved`), 200);
  check('the limit is reported', listed.limit === 3 && listed.items.length === 3);

  // Removing one, and deleting everything.
  expect('remove', await call(anna, 'POST', `${base}/saved/${saved.id}/remove`, {}), 200);
  check('removed', expect('after remove', await call(anna, 'GET', `${base}/saved`), 200).items.length === 2);
  const erased = expect('erase', await call(anna, 'POST', `${base}/erase`, {}), 200);
  check('everything deleted', erased.removed === 2 && expect('after erase', await call(anna, 'GET', `${base}/saved`), 200).items.length === 0);
  check('no history left behind', (await db.MediaResearchSavedCheck.count()) === 0);

  fake.close();
  await db.sequelize.close();
  done();
})();
