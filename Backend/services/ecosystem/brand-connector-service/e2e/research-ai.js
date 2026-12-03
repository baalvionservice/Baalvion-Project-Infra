// AI help: titles grounded in a real search result, a coach grounded in the user's own numbers, a rule-based audit, and exact credit accounting.
// Runs against a STAND-IN Anthropic and YouTube (nothing here calls either). Start the service with: ANTHROPIC_API_KEY=test-ai-key
// RESEARCH_AI_API_URL=http://127.0.0.1:3996 YOUTUBE_API_KEY=test-key-123 YOUTUBE_API_BASE=http://127.0.0.1:3996 RESEARCH_DAILY_QUOTA=3000
// RESEARCH_PUBLIC_DAILY_QUOTA=2000 RESEARCH_AI_MONTHLY_CREDITS=3 RESEARCH_AI_PRICE_IN=3 RESEARCH_AI_PRICE_OUT=15 (the same AI settings must be in this process).
const http = require('http');
const { token, call, expect, check, done } = require('./lib');

const calls = [];
const fake = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const send = (code, data) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
    if (url.pathname === '/v1/messages') {
      const b = JSON.parse(body);
      calls.push({ key: req.headers['x-api-key'], version: req.headers['anthropic-version'], body: b });
      const text = b.messages[0].content;
      if (text.includes('fail')) return send(500, {});
      if (text.includes('garbage')) return send(200, { model: 'm', content: [{ type: 'text', text: 'Sorry, I cannot do that.' }], usage: { input_tokens: 10, output_tokens: 5 } });
      const out = text.includes('My question') ? 'Your views fell over the last two weeks, from the numbers you shared. More data is needed about your upload dates.'
        : JSON.stringify({ titles: ['Stop overspending in 5 steps', 'The money habit that fixed my budget', 'Why you overspend and how to stop', 'A calmer way to budget', 'Budget without willpower'], description: 'A clear plan to stop overspending.', tags: ['budget', 'saving <b>money</b>', 'personal finance'] });
      return send(200, { model: 'claude-test', content: [{ type: 'text', text: out }], usage: { input_tokens: 1500, output_tokens: 600 } });
    }
    const vid = (id, v) => ({ id, snippet: { title: `Video ${id}`, description: '', channelId: 'UCsmall', channelTitle: 'Tiny', publishedAt: new Date().toISOString(), tags: ['budget'] }, statistics: { viewCount: String(v) }, contentDetails: { duration: 'PT10M' } });
    if (url.pathname === '/search') return send(200, { items: [{ id: { videoId: 'a1' } }, { id: { videoId: 'a2' } }] });
    if (url.pathname === '/videos') return send(200, { items: [vid('a1', 50000), vid('a2', 20000)] });
    if (url.pathname === '/channels') return send(200, { items: [{ id: 'UCsmall', statistics: { subscriberCount: '5000' } }] });
    return send(404, {});
  });
});

(async () => {
  await new Promise((ok) => fake.listen(3996, '127.0.0.1', ok));
  const db = require('../models');
  await db.MediaResearchSetting.upsert({ key: 'trial_days', value: 0 }); // the Free plan's limits are what these checks are about
  const base = '/media/me/research';
  const anna = token('anna'); const ben = token('ben'); const dora = token('dora'); const carl = token('carl', ['member'], { email_verified: false });
  const ask = { q: 'stop overspending', region: 'US', language: 'en' };

  expect('no sign-in', await call(null, 'POST', `${base}/ai/titles`, ask), 401);
  expect('unverified cannot use AI', await call(carl, 'POST', `${base}/ai/titles`, ask), 403);
  expect('a bad keyword', await call(anna, 'POST', `${base}/ai/titles`, { q: '<b>' }), 400);

  // Titles: grounded in the real search result, sent to the real request path with the right headers.
  const t = expect('titles', await call(anna, 'POST', `${base}/ai/titles`, ask), 200);
  check('five titles, a description and clean tags come back', t.titles.length === 5 && t.description.length > 5 && t.tags.every((x) => !/[<>]/.test(x)) && t.tags.length === 3);
  check('the credits are exact: 2,100 tokens at 1,000 a credit is 3', t.credits_charged === 3 && t.credits_remaining === 0);
  const sent = calls.at(-1);
  check('the request carries the key, the version and the model', sent.key === 'test-ai-key' && sent.version === '2023-06-01' && sent.body.model === 'claude-sonnet-5-5');
  check('the prompt tells the AI to use only the data, and carries the real search data', /ONLY the data/.test(sent.body.system) && sent.body.messages[0].content.includes('Video a1') && sent.body.messages[0].content.includes('stop overspending'));
  const row = await db.MediaResearchAiUsage.findOne({ where: { user_id: 'anna', feature: 'titles' } });
  check('the call is in the ledger with tokens, cost and credits', row.input_tokens === 1500 && row.output_tokens === 600 && Number(row.cost_usd) === 0.0135 && row.credits === 3 && row.ok === true);
  const over = await call(anna, 'POST', `${base}/ai/titles`, { ...ask, q: 'another topic here' });
  expect('the monthly credits are enforced', over, 403);
  check('and the reason is plain', /3 AI credits/.test(over.error?.message ?? ''));
  const usage = expect('usage', await call(anna, 'GET', `${base}/ai/usage`), 200);
  check('usage shows used and remaining', usage.used === 3 && usage.remaining === 0 && usage.monthly_credits === 3 && usage.enabled === true);

  // Failures are never charged.
  expect('the AI service failing', await call(ben, 'POST', `${base}/ai/titles`, { ...ask, q: 'fail now' }), 502);
  expect('an unusable answer', await call(ben, 'POST', `${base}/ai/titles`, { ...ask, q: 'garbage in' }), 502);
  const benRows = await db.MediaResearchAiUsage.findAll({ where: { user_id: 'ben' }, raw: true });
  check('both are recorded and neither is charged', benRows.length === 2 && benRows.every((r) => r.ok === false && r.credits === 0));
  check('so ben still has all his credits', expect('ben usage', await call(ben, 'GET', `${base}/ai/usage`), 200).remaining === 3);

  // Requests sent at the same moment cannot all spend the same balance.
  const eve = token('eve');
  const burst = await Promise.all([1, 2, 3, 4, 5].map((i) => call(eve, 'POST', `${base}/ai/titles`, { ...ask, q: `parallel topic ${i}` })));
  check('of five parallel requests exactly one is served', burst.filter((r) => r.status === 200).length === 1 && burst.every((r) => [200, 403, 429].includes(r.status)));
  const eveRows = await db.MediaResearchAiUsage.findAll({ where: { user_id: 'eve' }, raw: true });
  check('and only that one is charged, with nothing left in progress', eveRows.reduce((n, r) => n + r.credits, 0) === 3 && eveRows.every((r) => r.note !== 'in progress'));

  // A connected channel with real daily numbers (stored as the sync would): views falling.
  const conn = await db.MediaResearchConnection.create({ user_id: 'dora', youtube_channel_id: `UC${'d'.repeat(22)}`, title: 'Dora Channel', token_enc: 'x', scopes: '', monetary: false });
  const day = (i) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10);
  for (let i = 0; i < 28; i++) await db.MediaResearchConnectionDay.create({ connection_id: conn.id, day: day(i), views: i < 14 ? 1000 : 500, watch_minutes: i < 14 ? 3000 : 1000, subs_gained: i < 14 ? 5 : 0, subs_lost: i < 14 ? 1 : 1, revenue: null });
  const audit = expect('audit', await call(dora, 'GET', `${base}/channels/${conn.id}/audit`), 200);
  const titles = audit.findings.map((f) => f.title);
  check('the audit says views are falling, with the numbers', titles.includes('Views are falling') && audit.findings.find((f) => f.title === 'Views are falling').data.change_pct === -50);
  check('it flags falling watch time per view and no subscriber growth', titles.includes('Viewers are watching less per view') && titles.includes('No net subscriber growth'));
  check('it says plainly there is no revenue data and that it is not AI', titles.includes('No revenue data') && /Not AI/.test(audit.based_on));
  check('the audit cost nothing', (await db.MediaResearchAiUsage.count({ where: { user_id: 'dora' } })) === 0);
  expect('another user cannot audit it', await call(ben, 'GET', `${base}/channels/${conn.id}/audit`), 404);
  const young = await db.MediaResearchConnection.create({ user_id: 'dora', youtube_channel_id: `UC${'y'.repeat(22)}`, title: 'Young', token_enc: 'x', scopes: '', monetary: false });
  await db.MediaResearchConnectionDay.create({ connection_id: young.id, day: day(0), views: 1, watch_minutes: 1, subs_gained: 0, subs_lost: 0, revenue: null });
  check('too few days is said plainly', expect('young audit', await call(dora, 'GET', `${base}/channels/${young.id}/audit`), 200).enough === false);

  // The coach: answers from the user's own numbers, and cannot reach another user's channel.
  const coach = expect('coach', await call(dora, 'POST', `${base}/ai/coach`, { question: 'Why are my views dropping?', channel_id: conn.id }), 200);
  check('an answer comes back with its basis and credits', /views fell/.test(coach.answer) && /own numbers/.test(coach.based_on) && coach.credits_charged === 3);
  const asked = calls.at(-1).body;
  check('the prompt carries the real daily numbers and the question, and forbids promises', asked.messages[0].content.includes('Dora Channel') && asked.messages[0].content.includes('"views":1000') && asked.messages[0].content.includes('Why are my views dropping?') && /Never promise/.test(asked.system));
  expect('the coach cannot read another user\'s channel', await call(ben, 'POST', `${base}/ai/coach`, { question: 'Why are my views dropping?', channel_id: conn.id }), 404);
  expect('a question that is too short', await call(dora, 'POST', `${base}/ai/coach`, { question: 'hi' }), 400);

  // Deleting a person's research data deletes their AI history too.
  expect('erase', await call(anna, 'POST', `${base}/erase`, {}), 200);
  check('the AI history is deleted with it', (await db.MediaResearchAiUsage.count({ where: { user_id: 'anna' } })) === 0);

  fake.close();
  await db.sequelize.close();
  done();
})();
