// 12-month trends: paid plans only, saved copies first, one purchase per keyword set, daily limits, no fake data.
// STAND-IN for DataForSEO (nothing here is bought). Start the service with: DATAFORSEO_LOGIN=test-login DATAFORSEO_PASSWORD=test-pass
// DATAFORSEO_API_BASE=http://127.0.0.1:3993 RESEARCH_TRENDS_PER_USER_DAY=3 RESEARCH_TRENDS_SITE_DAY=4
const http = require('http');
const { token, call, expect, check, done } = require('./lib');

const bought = [];
const fake = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const send = (code, data) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
    if (req.headers.authorization !== `Basic ${Buffer.from('test-login:test-pass').toString('base64')}`) return send(401, { status_code: 40100 });
    const job = JSON.parse(body)[0];
    bought.push(job);
    if (job.keywords.includes('provider down')) return send(500, {});
    if (job.keywords.includes('no data here')) return send(200, { status_code: 20000, cost: 0.011, tasks: [{ status_code: 20000, result: [{ items: [] }] }] });
    const start = Date.parse('2026-01-04T00:00:00Z');
    const data = Array.from({ length: 52 }, (_, i) => {
      const from = new Date(start + i * 7 * 86_400_000);
      const to = new Date(from.getTime() + 6 * 86_400_000);
      return { date_from: from.toISOString().slice(0, 10), date_to: to.toISOString().slice(0, 10), missing_data: false, values: job.keywords.map((_, k) => (k === 0 ? 20 + (i > 43 ? 30 : 0) : 40)) };
    });
    send(200, { status_code: 20000, cost: 0.011, tasks: [{ status_code: 20000, result: [{ items: [{ type: 'google_trends_graph', data }] }] }] });
  });
});

(async () => {
  await new Promise((ok) => fake.listen(3993, '127.0.0.1', ok));
  const db = require('../models');
  const base = '/media/me/research';
  const pays = (user_id) => db.MediaResearchSubscription.upsert({ user_id, plan: 'creator', status: 'active', provider: 'razorpay', provider_ref: `sub_${user_id}`, current_period_end: new Date(Date.now() + 86_400_000 * 20) });
  const ask = (who, body) => call(who, 'POST', `${base}/trends`, { region: 'US', language: 'en', ...body });
  const free = token('free1'); const carl = token('carl', ['member'], { email_verified: false });
  const ann = token('ann'); const bob = token('bob'); const cy = token('cy');
  for (const u of ['ann', 'bob', 'cy', 'carl']) await pays(u);

  expect('no sign-in', await call(null, 'POST', `${base}/trends`, { keywords: ['budget tips'] }), 401);
  expect('unverified', await ask(carl, { keywords: ['budget tips'] }), 403);
  const denied = await ask(free, { keywords: ['budget tips'] });
  expect('the Free plan is refused', denied, 403);
  check('and told why', denied.error?.code === 'PLAN_REQUIRED');
  expect('markup', await ask(ann, { keywords: ['<b>x</b>'] }), 400);
  expect('six keywords', await ask(ann, { keywords: ['aa', 'bb', 'cc', 'dd', 'ee', 'ff'] }), 400);
  expect('a country with no data', await ask(ann, { keywords: ['budget tips'], region: 'ZZ' }), 400);
  expect('keywords too long to compare together', await ask(ann, { keywords: ['a'.repeat(59), 'b'.repeat(59)] }), 400);
  check('nothing was bought by any refusal', bought.length === 0);

  // Looking for a saved copy never buys.
  const peek = expect('peek', await ask(ann, { keywords: ['budget tips'], only_saved: true }), 200);
  check('nothing saved, nothing bought', peek.saved === false && peek.available === true && bought.length === 0);

  // The first request buys once; everyone after reads the saved copy.
  const first = expect('first', await ask(ann, { keywords: ['Budget  Tips'] }), 200);
  check('one purchase for one keyword over the last 12 months of YouTube', bought.length === 1 && bought[0].type === 'youtube' && bought[0].time_range === 'past_12_months' && bought[0].location_code === 2840 && bought[0].keywords[0] === 'budget tips');
  check('a real series with 52 weeks, a direction and an honest note', !first.cached && first.series.length === 1 && first.series[0].points.length === 52 && first.series[0].trend === 'rising' && /not the number of searches/.test(first.note) && /DataForSEO/.test(first.source));
  check('the price paid is never shown to the customer', !JSON.stringify(first).includes('cost'));
  const again = expect('again', await ask(bob, { keywords: ['budget tips'] }), 200);
  check('another person reads the saved copy and nothing more is bought', again.cached === true && bought.length === 1);
  check('saved copy is found by peeking', (await ask(cy, { keywords: ['BUDGET tips'], only_saved: true })).data.series.length === 1 && bought.length === 1);
  check('country and language are separate answers', (await ask(ann, { keywords: ['budget tips'], region: 'IN' })).status === 200 && bought.length === 2);

  // Comparing keywords is one purchase, whatever the order.
  const cmp = expect('compare', await ask(ann, { keywords: ['save money', 'budget tips', 'frugal'] }), 200);
  check('three keywords, one purchase, three series in the order asked', bought.length === 3 && bought[2].keywords.length === 3 && cmp.series.length === 3);
  await ask(bob, { keywords: ['frugal', 'save money', 'budget tips'] });
  check('the same set in another order is not bought again', bought.length === 3);

  // Failures are reported, are not saved, and are not retried.
  const down = await ask(cy, { keywords: ['provider down'] });
  expect('provider failure', down, 502);
  check('one attempt only, and nothing saved', bought.length === 4 && (await db.MediaResearchExplore.count({ where: { kind: 'trend', q: 'provider down' } })) === 0);
  expect('empty answer', await ask(cy, { keywords: ['no data here'] }), 502);
  check('also nothing saved', (await db.MediaResearchExplore.count({ where: { kind: 'trend', q: 'no data here' } })) === 0);

  // Daily limits: 3 a person, 4 for the site. Ann has fetched 3 saved rows today (budget tips US, IN, the compare).
  const limited = await ask(ann, { keywords: ['one more'] });
  expect('per-person limit', limited, 429);
  const siteBefore = bought.length;
  expect('the fourth site purchase', await ask(bob, { keywords: ['site four'] }), 200);
  const paused = await ask(cy, { keywords: ['site five'] });
  expect('site limit', paused, 503);
  check('the limits stopped purchases, and saved copies still open', bought.length === siteBefore + 1 && (await ask(cy, { keywords: ['site four'] })).status === 200);

  // Two people pressing together buy once.
  await db.MediaResearchExplore.destroy({ where: { kind: 'trend' } });
  const before = bought.length;
  const both = await Promise.all([ask(ann, { keywords: ['together now'] }), ask(bob, { keywords: ['together now'] })]);
  check('a simultaneous pair buys once', both.every((r) => r.status === 200) && bought.length === before + 1 && both.filter((r) => r.data.cached).length === 1);

  fake.close();
  await db.sequelize.close();
  done();
})();
