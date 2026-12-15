// Weekly summary: opt-in only. Needs migrations 001-040, the service on BASE with AUTH_API_URL=http://127.0.0.1:3998 (this file runs that stand-in), and RESEARCH_WEEKLY_EMAIL=on in this process.
const http = require('http');
const { token, call, expect, check, done } = require('./lib');
const db = require('../models');
const weekly = require('../service/researchWeekly');

const me = '/media/me/research';
const accounts = { ann: ['ann@example.com', true], bob: ['bob@example.com', true], cy: ['cy@example.com', true] };
const auth = http.createServer((req, res) => {
  const sub = JSON.parse(Buffer.from(req.headers.authorization.split('.')[1], 'base64url')).sub;
  const [email, emailVerified] = accounts[sub] || [`${sub}@example.com`, true];
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ data: { email, emailVerified } }));
});
const dayAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

(async () => {
  await new Promise((resolve) => auth.listen(3998, '127.0.0.1', resolve));
  const ann = token('ann'); const bob = token('bob'); const cy = token('cy');
  for (const u of ['ann', 'bob', 'cy']) {
    const c = await db.MediaResearchConnection.create({ user_id: u, youtube_channel_id: `UC${u}`.padEnd(24, 'x'), title: `${u} channel`, token_enc: 'x', scopes: '', monetary: false, last_synced_at: u === 'cy' ? new Date(Date.now() - 6 * 86_400_000) : new Date() });
    for (let d = 1; d <= 14; d += 1) await db.MediaResearchConnectionDay.create({ connection_id: c.id, day: dayAgo(d), views: d <= 7 ? 200 : 100, subs_gained: 2, subs_lost: 1 });
  }

  const start = expect('prefs start', await call(ann, 'GET', `${me}/email-prefs`), 200);
  check('off by default', start.weekly_summary === false);
  const prev = expect('preview before choosing', await call(ann, 'GET', `${me}/weekly-preview`), 200);
  check('preview built from real numbers', prev.available && /1,400 views/.test(prev.text) && /up 100%/.test(prev.text) && /\+7 subscribers/.test(prev.text));
  check('preview has the stop link and address', /unsubscribe\?token=/.test(prev.text) && /Koraput/.test(prev.text));
  check('preview does not create a record', (await db.MediaResearchEmailPref.count({ where: { user_id: 'ann' } })) === 0);

  const stale = expect('stale preview', await call(cy, 'GET', `${me}/weekly-preview`), 200);
  check('numbers older than 4 days are not reported', stale.available === false);
  expect('turning on needs a clear yes', await call(ann, 'PUT', `${me}/email-prefs`, { weekly_summary: true }), 400);
  const on = expect('turn on', await call(ann, 'PUT', `${me}/email-prefs`, { weekly_summary: true, consent: true }), 200);
  check('on with sign-in email', on.weekly_summary === true && on.email === 'ann@example.com');
  expect('turn on bob', await call(bob, 'PUT', `${me}/email-prefs`, { weekly_summary: true, consent: true }), 200);
  expect('bob changes his mind', await call(bob, 'PUT', `${me}/email-prefs`, { weekly_summary: false }), 200);
  expect('unknown field refused', await call(cy, 'PUT', `${me}/email-prefs`, { weekly_summary: false, email: 'x@y.z' }), 400);

  // The job: only ann (opted in) gets mail. bob turned it off, cy never chose.
  const before = await db.MediaOutbox.count();
  const first = await weekly.runDue();
  check('one summary queued', first.queued === 1);
  const rows = await db.MediaOutbox.findAll({ order: [['id', 'DESC']], limit: 1 });
  check('only ann is mailed', (await db.MediaOutbox.count()) === before + 1 && rows[0].to_email === 'ann@example.com');
  check('mail has numbers and stop link', /1,400 views/.test(rows[0].body) && /unsubscribe\?token=/.test(rows[0].body));
  check('not queued again the same week', (await weekly.runDue()).queued === 0);

  // A week on, the channels have been read again.
  await db.MediaResearchConnection.update({ last_synced_at: new Date(Date.now() + 8 * 86_400_000) }, { where: {} });
  // Someone with nothing to report is skipped even if opted in.
  await db.MediaResearchEmailPref.create({ user_id: 'dee', email: 'dee@example.com', weekly_summary: true, consented_at: new Date(), unsubscribe_token: 'd'.repeat(48) });
  check('a week later only ann is mailed again', (await weekly.runDue({ now: Date.now() + 8 * 86_400_000 })).queued === 1);
  check('dee got nothing', (await db.MediaOutbox.count({ where: { to_email: 'dee@example.com' } })) === 0);

  // Unsubscribe link.
  const token48 = (await db.MediaResearchEmailPref.findByPk('ann')).unsubscribe_token;
  expect('bad token', await call(null, 'POST', '/media/public/research/unsubscribe', { token: 'nope' }), 404);
  expect('unsubscribe', await call(null, 'POST', '/media/public/research/unsubscribe', { token: token48 }), 200);
  check('now off', (await call(ann, 'GET', `${me}/email-prefs`)).data.weekly_summary === false);
  const later = await weekly.runDue({ now: Date.now() + 8 * 86_400_000 });
  check('nothing after unsubscribing', (await db.MediaOutbox.count({ where: { to_email: 'ann@example.com' } })) === 2 && later.queued === 0);

  // Privacy.
  expect('turn on again', await call(ann, 'PUT', `${me}/email-prefs`, { weekly_summary: true, consent: true }), 200);
  const exp = expect('export', await call(ann, 'GET', `${me}/export`), 200);
  check('export includes the choice', exp && exp.weekly_email && exp.weekly_email.weekly_summary === true);
  expect('erase', await call(ann, 'POST', `${me}/erase`), 200);
  check('erase removes it', (await db.MediaResearchEmailPref.count({ where: { user_id: 'ann' } })) === 0);

  auth.close();
  done();
  process.exit(process.exitCode || 0);
})().catch((e) => { console.error(e); process.exit(1); });
