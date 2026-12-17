// Visit streak. Needs migrations 001-041 and the service on BASE with TRUST_PROXY_HOPS=2.
const { token, call, expect, check, done } = require('./lib');
const db = require('../models');
const visits = require('../service/researchVisits');

const me = '/media/me/research';
const DAY = 86_400_000;

(async () => {
  const ann = token('vann');
  expect('visit needs sign-in', await call(null, 'POST', `${me}/visit`), 401);
  const first = expect('first visit', await call(ann, 'POST', `${me}/visit`), 200);
  check('streak of one', first.current === 1 && first.visited_today === true && first.last7.length === 7);
  const again = expect('same day again', await call(ann, 'POST', `${me}/visit`), 200);
  check('same day counts once', again.current === 1 && (await db.MediaResearchVisit.count({ where: { user_id: 'vann' } })) === 1);

  // Three days before today, then today: 4 in a row. A gap resets it.
  const now = Date.now();
  for (const n of [1, 2, 3, 6, 7]) await visits.record('vann', now - n * DAY);
  let s = await visits.streak('vann', now);
  check('four in a row, gap before', s.current === 4 && s.longest === 4);
  // Not opened yet today: yesterday's streak still stands.
  await db.MediaResearchVisit.destroy({ where: { user_id: 'vann', day: visits.dayOf(now) } });
  s = await visits.streak('vann', now);
  check('streak kept until the day ends', s.current === 3 && s.visited_today === false);
  // Missed a whole day: gone.
  s = await visits.streak('vann', now + DAY);
  check('missed day resets', s.current === 0);

  // Each person has their own.
  const bob = expect('bob visits', await call(token('vbob'), 'POST', `${me}/visit`), 200);
  check('bob has his own', bob.current === 1);

  // Old rows are purged, recent ones kept.
  await visits.record('vbob', now - 100 * DAY);
  await visits.purge(now);
  check('purge drops only old rows', (await db.MediaResearchVisit.count({ where: { user_id: 'vbob' } })) === 1);

  const exp = expect('export', await call(ann, 'GET', `${me}/export`), 200);
  check('export lists visit days', Array.isArray(exp.visit_days) && exp.visit_days.length >= 3);
  expect('erase', await call(ann, 'POST', `${me}/erase`), 200);
  check('erase removes visits', (await db.MediaResearchVisit.count({ where: { user_id: 'vann' } })) === 0);
  done();
  process.exit(process.exitCode || 0);
})().catch((e) => { console.error(e); process.exit(1); });
