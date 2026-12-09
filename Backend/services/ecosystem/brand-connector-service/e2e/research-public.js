// The public research website's API: no sign-in, saved answers, its own daily share of YouTube units, and the waitlist.
// Start the service with YOUTUBE_API_KEY=test-key-123 YOUTUBE_API_BASE=http://127.0.0.1:3992
// RESEARCH_DAILY_QUOTA=1000 RESEARCH_PUBLIC_DAILY_QUOTA=250 RESEARCH_PUBLIC_DAILY_SEARCHES=2 on a fresh database. A pretend YouTube is started here.
const http = require('http');
const { token, call, expect, check, done } = require('./lib');

const KEY = 'test-key-123';
const fake = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const send = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (url.searchParams.get('key') !== KEY) return send(403, {});
  const path = url.pathname.slice(1);
  const video = (id, views) => ({ id, snippet: { title: `Video ${id} #budget`, description: '', channelId: 'UCsmall', channelTitle: 'Tiny', publishedAt: new Date().toISOString(), tags: ['budget'] }, statistics: { viewCount: String(views) }, contentDetails: { duration: 'PT10M' } });
  if (path === 'search') return send(200, { items: [{ id: { videoId: 'a1' } }, { id: { videoId: 'a2' } }] });
  if (path === 'channels') return send(200, { items: [{ id: 'UCsmall', statistics: { subscriberCount: '5000' } }] });
  if (path === 'videos') return send(200, { items: url.searchParams.get('chart') ? [video('t1', 1000000)] : [video('a1', 50000), video('a2', 20000)] });
  return send(404, {});
});

(async () => {
  await new Promise((ok) => fake.listen(3992, '127.0.0.1', ok));
  const base = '/media/public/research';
  const explore = (q, extra = '') => call(null, 'GET', `${base}/explore?q=${encodeURIComponent(q)}${extra}`);

  // No sign-in needed, and nothing internal comes back.
  const first = expect('first search', await explore('budget tips'), 200);
  check('every result has a verdict with its six checks, and views an hour', first.verdict && first.verdict.checks.length === 6 && ['enter', 'wait', 'avoid', 'unclear'].includes(first.verdict.verdict) && first.ranking.every((v) => typeof v.views_per_hour === 'number'));
  check('a real picture', first.results === 2 && first.ranking.length === 2 && typeof first.score === 'number' && /no rank is guaranteed/.test(first.note));
  check('fresh the first time', first.cached === false && first.age_minutes === 0);
  check('no internal fields', !('quota' in first) && !('created_by' in first) && !('id' in first));
  const again = expect('same question', await explore('  Budget   TIPS '), 200);
  check('the same words in any case or spacing share one answer', again.cached === true);

  // The public share allows two fresh searches; the third is turned away politely.
  expect('second keyword', await explore('saving money'), 200);
  const third = await explore('investing basics');
  expect('third keyword is refused', third, 503);
  check('and says why in plain words', /capacity/.test(third.error?.message ?? ''));
  check('saved answers still work when the share is used up', expect('saved again', await explore('budget tips'), 200).cached === true);

  // With no quota extension, new lookups run out on busy days. An older saved answer is then served, clearly labelled, instead of an error.
  const db = require('../models');
  await db.MediaResearchExplore.update({ explored_at: new Date(Date.now() - 3 * 86_400_000) }, { where: { q: 'budget tips' } });
  const older = expect('an older saved answer while new lookups are paused', await explore('budget tips'), 200);
  check('it is labelled as older', older.stale === true && older.cached === true && older.age_minutes > 24 * 60);
  check('a normal saved answer is not labelled older', expect('a recent one', await explore('saving money'), 200).stale === false);
  await db.MediaResearchExplore.update({ explored_at: new Date(Date.now() - 9 * 86_400_000) }, { where: { q: 'budget tips' } });
  expect('a week-old answer is too old to serve', await explore('budget tips'), 503);

  // The team's own allowance is untouched by the public share running out.
  const boss = token('boss', ['super_admin']);
  expect('add manager', await call(boss, 'POST', '/staff', { user_id: 'pb1', display_name: 'Manager', role: 'creator_manager' }), 201);
  const staffAnswer = await call(token('pb1'), 'POST', '/media/staff/research/explore', { q: 'investing basics', region: 'US', language: 'en' });
  check('the team can still explore', staffAnswer.status === 200 && staffAnswer.data.cached === false);

  // Validation.
  expect('too short', await explore('a'), 400);
  expect('markup refused', await explore('<script>'), 400);
  expect('bad region', await explore('budget tips', '&region=USA'), 400);
  expect('missing keyword', await call(null, 'GET', `${base}/explore`), 400);

  // Trending: one unit, saved for the hour.
  const hot = expect('trending', await call(null, 'GET', `${base}/trending?region=IN`), 200);
  check('trending result', hot.region === 'IN' && hot.items[0].hashtags[0] === 'budget' && hot.cached === false);
  check('trending is saved', expect('trending again', await call(null, 'GET', `${base}/trending?region=IN`), 200).cached === true);

  // Waitlist: validated, consent required, and the same answer for a new or a known address.
  expect('bad email', await call(null, 'POST', `${base}/waitlist`, { email: 'nope', plan: 'creator', consent: true }), 400);
  expect('no consent', await call(null, 'POST', `${base}/waitlist`, { email: 'a@example.com', plan: 'creator', consent: false }), 400);
  expect('unknown plan', await call(null, 'POST', `${base}/waitlist`, { email: 'a@example.com', plan: 'free', consent: true }), 400);
  const joined = expect('join', await call(null, 'POST', `${base}/waitlist`, { email: 'Person@Example.com', plan: 'creator', consent: true }), 201);
  const known = expect('join again', await call(null, 'POST', `${base}/waitlist`, { email: 'person@example.com', plan: 'premium', consent: true }), 201);
  check('a known address gets the same answer', joined.joined === true && known.joined === true && Object.keys(joined).join() === Object.keys(known).join());

  fake.close();
  await db.sequelize.close();
  done();
})();
