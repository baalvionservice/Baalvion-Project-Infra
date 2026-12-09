// Share links, feedback, and the dashboard's region/channel filters. Start the service with TRUST_PROXY_HOPS=2 on a fresh database with migrations 001-026.
const { token, call, expect, check, done } = require('./lib');

(async () => {
  const db = require('../models');
  const me = '/media/me/research'; const pub = '/media/public/research'; const st = '/media/staff/research';
  await db.MediaResearchSetting.upsert({ key: 'trial_days', value: 0 });
  const ida = token('ida'); const joe = token('joe'); const boss = token('boss', ['super_admin']);
  const at = (d) => new Date(Date.now() - d * 86400000);

  // Data for ida: two regions, two connected channels with daily numbers, a deal that must never be shared.
  const a = await db.MediaResearchSaved.create({ user_id: 'ida', q: 'budget travel', region: 'IN', language: 'en' });
  const b = await db.MediaResearchSaved.create({ user_id: 'ida', q: 'london food', region: 'GB', language: 'en' });
  await db.MediaResearchSavedCheck.bulkCreate([{ saved_id: a.id, checked_at: at(2), score: 60, small_wins: 3, median_views: 900 }, { saved_id: b.id, checked_at: at(2), score: 40, small_wins: 1, median_views: 300 }]);
  const c1 = await db.MediaResearchConnection.create({ user_id: 'ida', youtube_channel_id: 'UC1', title: 'Ida Main', token_enc: 'x' });
  const c2 = await db.MediaResearchConnection.create({ user_id: 'ida', youtube_channel_id: 'UC2', title: 'Ida Second', token_enc: 'x' });
  const day = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  await db.MediaResearchConnectionDay.bulkCreate([
    { connection_id: c1.id, day: day(1), views: 100, watch_minutes: 600, subs_gained: 5, subs_lost: 1 },
    { connection_id: c2.id, day: day(1), views: 40, watch_minutes: 120, subs_gained: 2, subs_lost: 0 },
  ]);
  await db.MediaResearchDeal.create({ user_id: 'ida', brand_name: 'SecretBrand', title: 'x', status: 'agreed', currency: 'USD', fee_minor: 12345 });

  // ---- dashboard filters ----
  const all = expect('dashboard', await call(ida, 'GET', `${me}/dashboard`), 200);
  check('regions are listed with counts', all.filters.regions.length === 2 && all.keywords.total === 2);
  check('channels are listed', all.channels.list.length === 2 && all.channels.views.total === 140);
  const gb = expect('region filter', await call(ida, 'GET', `${me}/dashboard?region=gb`), 200);
  check('region filter keeps only that region', gb.keywords.total === 1 && gb.keywords.items[0].q === 'london food' && gb.filters.region === 'GB');
  const one = expect('channel filter', await call(ida, 'GET', `${me}/dashboard?channel=${c1.id}`), 200);
  check('channel filter keeps only that channel', one.channels.views.total === 100 && one.channels.watch_hours === 10 && one.channels.subs.total === 4);
  check('watch hours has a daily series', one.channels.watch.series.some((p) => p.value === 10));
  const theirs = expect('someone else channel', await call(joe, 'GET', `${me}/dashboard?channel=${c1.id}`), 200);
  check('another person cannot read a channel by id', theirs.channels.views.total === 0 && theirs.channels.connected === 0);
  check('bad region is ignored', (await call(ida, 'GET', `${me}/dashboard?region=zzzz`)).data.keywords.total === 2);

  // ---- share links ----
  expect('create needs sign-in', await call(null, 'POST', `${me}/share`, {}), 401);
  expect('bad days refused', await call(ida, 'POST', `${me}/share`, { days: 1000 }), 400);
  const link = expect('create', await call(ida, 'POST', `${me}/share`, { label: 'For my manager', days: 7 }), 201);
  check('token shown once, path built from it', link.token.length >= 30 && link.path === `/shared/${link.token}`);
  check('only a hash is stored', (await db.MediaResearchShare.count({ where: { token_hash: link.token } })) === 0);
  const seen = expect('public view, no sign-in', await call(null, 'GET', `${pub}/shared/${link.token}`), 200);
  check('shows keywords and channel numbers', seen.keywords.items.length === 2 && seen.channels.views.total === 140 && seen.channels.titles.length === 2);
  const flat = JSON.stringify(seen);
  check('never shows deals, money, email, usage or plan', !/SecretBrand|12345|fee_minor|"email"|"plan"|"pipeline"|"credits|"revenue"|@/.test(flat) && ['deals', 'activity', 'ai', 'insights', 'content'].every((k) => seen[k] === undefined));
  const listed = expect('list', await call(ida, 'GET', `${me}/share`), 200);
  check('views are counted', listed.items.length === 1 && listed.items[0].views === 1);
  check('a stranger cannot list or remove it', (await call(joe, 'GET', `${me}/share`)).data.items.length === 0);
  expect('stranger cannot remove', await call(joe, 'POST', `${me}/share/${link.id}/remove`, {}), 404);
  expect('unknown link', await call(null, 'GET', `${pub}/shared/${'x'.repeat(32)}`), 404);
  expect('short junk link', await call(null, 'GET', `${pub}/shared/abc`), 404);
  expect('remove', await call(ida, 'POST', `${me}/share/${link.id}/remove`, {}), 200);
  expect('removed link stops working', await call(null, 'GET', `${pub}/shared/${link.token}`), 404);
  const old = expect('another', await call(ida, 'POST', `${me}/share`, {}), 201);
  await db.MediaResearchShare.update({ expires_at: at(1) }, { where: { id: old.id } });
  expect('expired link stops working', await call(null, 'GET', `${pub}/shared/${old.token}`), 404);
  for (let i = 0; i < 5; i += 1) expect(`fill ${i}`, await call(ida, 'POST', `${me}/share`, {}), 201);
  expect('sixth active link refused', await call(ida, 'POST', `${me}/share`, {}), 409);

  // ---- feedback ----
  expect('feedback needs sign-in', await call(null, 'POST', `${me}/feedback`, { message: 'hello there' }), 401);
  expect('too short', await call(ida, 'POST', `${me}/feedback`, { message: 'a' }), 400);
  expect('unknown field', await call(ida, 'POST', `${me}/feedback`, { message: 'hello there', admin: true }), 400);
  expect('send', await call(ida, 'POST', `${me}/feedback`, { message: 'The chart should show weekly view.', page: '/dashboard' }), 201);
  const inbox = expect('staff reads it', await call(boss, 'GET', `${st}/feedback`), 200);
  check('staff sees when it was sent', inbox.items.every((f) => !Number.isNaN(Date.parse(f.created_at))));
  check('staff sees message and sender id, no email', inbox.items.some((f) => f.message.includes('weekly') && f.user_id === 'ida') && !JSON.stringify(inbox).includes('@'));
  expect('members cannot read the inbox', await call(ida, 'GET', `${st}/feedback`), 403);
  const exp = expect('export', await call(ida, 'GET', `${me}/export`), 200);
  check('export includes sharing and feedback', exp.sharing && exp.sharing.feedback.length === 1 && exp.sharing.share_links.length >= 1);
  done();
  process.exit();
})();
