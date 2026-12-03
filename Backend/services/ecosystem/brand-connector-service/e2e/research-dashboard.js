// The signed-in dashboard read. Start the service with TRUST_PROXY_HOPS=2 on a fresh database with migrations 001-024.
const { token, call, expect, check, done } = require('./lib');

(async () => {
  const db = require('../models');
  const me = '/media/me/research';
  await db.MediaResearchSetting.upsert({ key: 'trial_days', value: 0 });
  const dina = token('dina'); const eli = token('eli');

  expect('needs sign-in', await call(null, 'GET', `${me}/dashboard`), 401);
  const empty = expect('empty dashboard', await call(dina, 'GET', `${me}/dashboard`), 200);
  check('empty: no keywords, no average', empty.keywords.total === 0 && empty.keywords.average === null);
  check('empty: series span the range', empty.keywords.trend.length === 30 && empty.channels.views.series.length === 30);
  check('empty: no insights invented', empty.insights.length === 0 && empty.activity.length === 0);
  check('range is limited to known values', (await call(dina, 'GET', `${me}/dashboard?days=7`)).data.range === 7 && (await call(dina, 'GET', `${me}/dashboard?days=5000`)).data.range === 30);

  const a = await db.MediaResearchSaved.create({ user_id: 'dina', q: 'budget travel', region: 'US', language: 'en' });
  const b = await db.MediaResearchSaved.create({ user_id: 'dina', q: 'cheap flights', region: 'US', language: 'en' });
  await db.MediaResearchSaved.create({ user_id: 'eli', q: 'someone else', region: 'US', language: 'en' });
  const at = (d) => new Date(Date.now() - d * 86400000);
  await db.MediaResearchSavedCheck.bulkCreate([
    { saved_id: a.id, checked_at: at(3), score: 40, small_wins: 1, median_views: 1000 },
    { saved_id: a.id, checked_at: at(1), score: 60, small_wins: 3, median_views: 2000 },
    { saved_id: b.id, checked_at: at(20), score: 70, small_wins: 2, median_views: 500 },
  ]);
  await db.MediaResearchDeal.bulkCreate([
    { user_id: 'dina', brand_name: 'Acme', title: 'Review', status: 'agreed', currency: 'USD', fee_minor: 10000 },
    { user_id: 'dina', brand_name: 'Beta', title: 'Spot', status: 'agreed', currency: 'INR', fee_minor: 500000 },
    { user_id: 'eli', brand_name: 'Other', title: 'x', status: 'agreed', currency: 'USD', fee_minor: 999 },
  ]);
  const d = expect('dashboard', await call(dina, 'GET', `${me}/dashboard`), 200);
  check('only her keywords', d.keywords.total === 2 && d.keywords.items.every((k) => k.q !== 'someone else'));
  const k = d.keywords.items.find((x) => x.q === 'budget travel');
  check('latest, previous and history', k.score === 60 && k.previous === 40 && k.history.join() === '40,60');
  check('average of latest scores', d.keywords.average === 65);
  check('small wins add up', d.keywords.small_wins === 5);
  check('deals grouped per currency, never summed', d.deals.pipeline.agreed.count === 2 && d.deals.pipeline.agreed.by_currency.USD === 10000 && d.deals.pipeline.agreed.by_currency.INR === 500000);
  check('insight for a rising keyword', d.insights.some((i) => /rose 20/.test(i.text)));
  check('activity is newest first', d.activity.length >= 2 && new Date(d.activity[0].at) >= new Date(d.activity[1].at));
  check('every saved keyword and activity row carries a real date', d.keywords.items.every((x) => !Number.isNaN(Date.parse(x.saved_at))) && d.activity.every((a) => !Number.isNaN(Date.parse(a.at))));
  const other = expect('other user', await call(eli, 'GET', `${me}/dashboard`), 200);
  check('nothing leaks across users', other.keywords.total === 1 && other.deals.total === 1 && other.deals.pipeline.agreed.by_currency.USD === 999);
  done();
  process.exit();
})();
