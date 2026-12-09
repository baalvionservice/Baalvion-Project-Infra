// AI help: titles grounded in a real search result, a coach grounded in the user's own numbers, a rule-based audit, and exact credit accounting.
// Runs against a STAND-IN Anthropic and YouTube (nothing here calls either). Start the service with: ANTHROPIC_API_KEY=test-ai-key
// RESEARCH_AI_API_URL=http://127.0.0.1:3996 YOUTUBE_API_KEY=test-key-123 YOUTUBE_API_BASE=http://127.0.0.1:3996 RESEARCH_DAILY_QUOTA=3000
// RESEARCH_PUBLIC_DAILY_QUOTA=2000 RESEARCH_AI_MONTHLY_CREDITS=3 RESEARCH_AI_PRICE_IN=3 RESEARCH_AI_PRICE_OUT=15 (the same AI settings must be in this process).
// The same stand-in plays Baalvion AI's developer API: RESEARCH_IMAGE_API_URL=http://127.0.0.1:3996 RESEARCH_IMAGE_API_KEY=test-image-key
// RESEARCH_IMAGE_CREDITS=2 RESEARCH_IMAGE_COST_USD=0.006 RESEARCH_IMAGE_WAIT_MS=2500
const http = require('http');
const { token, call, expect, check, done } = require('./lib');

const calls = [];
const bought = [];
const PICTURE = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 9)]);
const fake = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const send = (code, data) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
    const reply = (data, code = 200) => send(code, { success: true, data });
    if (url.pathname === '/api/v1/generations') {
      const b = JSON.parse(body);
      bought.push({ auth: req.headers.authorization, idem: req.headers['idempotency-key'], body: b });
      if (b.prompt.includes('empty account')) return send(402, { success: false, error: { code: 'INSUFFICIENT_CREDITS' } });
      if (b.prompt.includes('forbidden thing')) return send(400, { success: false, error: { code: 'CONTENT_NOT_ALLOWED' } });
      const id = ['slow', 'broken', 'blocked', 'elsewhere', 'webpage'].find((w) => b.prompt.includes(w)) || 'fine';
      return reply({ id, status: 'queued' }, 202);
    }
    const job = url.pathname.match(/^\/api\/v1\/generations\/(\w+)(\/cancel)?$/);
    if (job) {
      const [, id, cancel] = job;
      if (cancel) { bought.push({ cancelled: id }); return reply({ id, status: 'canceled' }); }
      if (id === 'slow') return reply({ id, status: 'running' });
      if (id === 'broken') return reply({ id, status: 'failed', error: { code: 'PROVIDER_FAILED' } });
      if (id === 'blocked') return reply({ id, status: 'failed', error: { code: 'CONTENT_BLOCKED' } });
      const link = { fine: 'https://files.ai.example/v1/files/token123', elsewhere: 'http://169.254.169.254/latest', webpage: 'https://files.ai.example/v1/files/page' }[id];
      return reply({ id, status: 'succeeded', outputs: [{ url: link }] });
    }
    if (url.pathname === '/v1/files/token123') { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end(PICTURE); }
    if (url.pathname === '/v1/files/page') { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end('<html>not a picture</html>'); }
    if (url.pathname === '/v1/messages') {
      const b = JSON.parse(body);
      calls.push({ key: req.headers['x-api-key'], version: req.headers['anthropic-version'], beta: req.headers['anthropic-beta'], body: b });
      const content = b.messages[0].content;
      if (Array.isArray(content)) return send(200, { model: 'claude-test', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ summary: 'Clear subject, small words.', text_on_picture: 'SAVE MORE', strengths: ['One clear subject'], problems: ['Words are small <b>on phones</b>'], suggestions: ['Use fewer, larger words'] }) }], usage: { input_tokens: 1600, output_tokens: 300 } });
      const text = content;
      if (text.startsWith('The video is')) return send(200, { model: 'claude-test', content: [{ type: 'text', text: JSON.stringify({ moments: [{ start: 10, end: 40, title: 'The <b>big</b> mistake', why: 'A complete thought.' }, { start: 12, end: 38, title: 'Same again', why: 'x' }, { start: 100, end: 900, title: 'Too long', why: 'x' }, { start: -5, end: 20, title: 'Before the start', why: 'x' }, { start: 60, end: 62, title: 'Too short', why: 'x' }, { start: 270, end: 999, title: 'Ending', why: 'Wraps up.' }] }) }], usage: { input_tokens: 900, output_tokens: 100 } });
      if (text.includes('fail')) return send(500, {});
      if (text.startsWith('Title to read')) {
        const axes = ['clarity', 'curiosity', 'emotion', 'readability', 'relevance'].filter((a) => !(text.includes('missing axis') && a === 'emotion'));
        const scores = Object.fromEntries(axes.map((a) => [a, { rating: a === 'curiosity' ? 'Fair' : 'strong', note: 'The words <b>say</b> it plainly.' }]));
        return send(200, { model: 'claude-test', content: [{ type: 'text', text: JSON.stringify({ summary: 'A clear title.', scores, rewrites: text.includes('one rewrite') ? ['Only one'] : ['Stop overspending today', 'Stop overspending today', 'A calmer way to budget'] }) }], usage: { input_tokens: 400, output_tokens: 200 } });
      }
      if (text.startsWith('Plan ') && text.includes(' uploads from')) {
        const asked = Number(/^Plan (\d+) uploads/.exec(text)[1]);
        const n = text.includes('only a few') ? 4 : asked;
        const plan = Array.from({ length: n }, (_, i) => ({ title: `Plan video ${i + 1} about <b>budgets</b>`, concept: 'Show the steps.', keyword: 'budget', format: i % 3 ? 'Short' : 'video', category: 'tutorial', why: 'Small channels already win.' }));
        return send(200, { model: 'claude-test', content: [{ type: 'text', text: JSON.stringify({ plan }) }], usage: { input_tokens: 900, output_tokens: 1200 } });
      }
      if (text.startsWith('Plan video ideas') && !text.includes('garbage') && !text.includes('declineme')) {
        const n = text.includes('only twelve') ? 12 : 22;
        const ideas = Array.from({ length: n }, (_, i) => ({ title: `Idea number ${i + 1} about <b>budgets</b>`, concept: 'Show the steps.', angle: 'Real numbers', audience: 'Students', format: i % 2 ? 'Short' : 'tutorial', keywords: ['budget'], hashtags: ['money', '#budget'], why: 'Small channels already win this topic.' }));
        if (text.includes('duplicates')) ideas.forEach((i) => { i.title = 'Same title'; });
        return send(200, { model: 'claude-test', content: [{ type: 'text', text: JSON.stringify({ ideas }) }], usage: { input_tokens: 900, output_tokens: 1200 } });
      }
      if (text.includes('declineme')) return send(200, { model: 'm', stop_reason: 'refusal', content: [], usage: { input_tokens: 10, output_tokens: 0 } });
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
  check('with room for the reasoning, low effort, and a retry on another model if declined', sent.body.max_tokens === 4000 && sent.body.output_config.effort === 'low' && sent.body.fallbacks === 'default' && sent.beta === 'server-side-fallback-2026-07-01');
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
  const declined = await call(ben, 'POST', `${base}/ai/titles`, { ...ask, q: 'declineme please' });
  check('a declined request says so', declined.status === 422 && declined.error.code === 'DECLINED');
  const benRows = await db.MediaResearchAiUsage.findAll({ where: { user_id: 'ben' }, raw: true });
  check('all three are recorded and none is charged', benRows.length === 3 && benRows.every((r) => r.ok === false && r.credits === 0));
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

  // Thumbnail review: the picture itself reaches the AI, nothing is kept, and a file that is not a picture is refused before any money is spent.
  const finn = token('finn');
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]).toString('base64');
  const before = calls.length;
  expect('no sign-in for thumbnails', await call(null, 'POST', `${base}/ai/thumbnail`, { media_type: 'image/jpeg', image: jpeg }), 401);
  expect('a file that is not what it says', await call(finn, 'POST', `${base}/ai/thumbnail`, { media_type: 'image/png', image: jpeg }), 400);
  expect('a kind we do not take', await call(finn, 'POST', `${base}/ai/thumbnail`, { media_type: 'image/svg+xml', image: jpeg }), 400);
  expect('a picture that is too big', await call(finn, 'POST', `${base}/ai/thumbnail`, { media_type: 'image/jpeg', image: 'A'.repeat(900_004) }), 400);
  check('none of those reached the AI', calls.length === before);
  const review = expect('thumbnail review', await call(finn, 'POST', `${base}/ai/thumbnail`, { title: 'Stop overspending', media_type: 'image/jpeg', image: jpeg }), 200);
  const shown = calls.at(-1).body;
  check('the picture and the title are what was sent', shown.messages[0].content[0].type === 'image' && shown.messages[0].content[0].source.data === jpeg && shown.messages[0].content[1].text.includes('Stop overspending') && /Never predict clicks/.test(shown.system));
  check('a clean review comes back with its credits', review.suggestions.length === 1 && review.problems.every((x) => !/[<>]/.test(x)) && review.credits_charged === 2 && /not a promise/.test(review.based_on));
  const kept = await db.MediaResearchAiUsage.findAll({ where: { user_id: 'finn' }, raw: true });
  check('the ledger keeps the cost, not the picture', kept.length === 1 && kept[0].feature === 'thumbnail' && !JSON.stringify(kept).includes(jpeg.slice(0, 60)));

  // Thumbnail backgrounds: bought through Baalvion AI, charged only when a real picture arrives.
  const make = (who, prompt) => call(who, 'POST', `${base}/ai/thumbnail-image`, { prompt });
  const gina = token('gina'); const hari = token('hari');
  const pays = (user_id) => db.MediaResearchSubscription.upsert({ user_id, plan: 'creator', status: 'active', provider: 'razorpay', provider_ref: `sub_${user_id}`, current_period_end: new Date(Date.now() + 86_400_000 * 20) });
  // Pictures are for paying members: not the Free plan, and not free days.
  const fern = token('fern'); const tara = token('tara');
  await db.MediaResearchGrant.create({ user_id: 'tara', source: 'trial', ref: 'trial', days: 1, requested_days: 1, starts_at: new Date(Date.now() - 1000), ends_at: new Date(Date.now() + 86_400_000) });
  for (const [who, label] of [[fern, 'the Free plan'], [tara, 'a free trial']]) {
    const r = await make(who, 'a calm desk');
    check(`${label} cannot order pictures, and is told why`, r.status === 403 && r.error.code === 'PLAN_REQUIRED' && /paid plans/.test(r.error.message));
    check(`${label} is shown as not a member for pictures`, (await call(who, 'GET', `${base}/ai/usage`)).data.pictures.member === false);
  }
  const trialCredits = (await call(tara, 'GET', `${base}/ai/usage`)).data.monthly_credits;
  check('free days get a limited AI allowance, not the full paid one', trialCredits > 3 && trialCredits <= 500);
  await pays('gina'); await pays('hari');
  expect('no sign-in for pictures', await make(null, 'a calm desk'), 401);
  expect('unverified cannot make pictures', await make(carl, 'a calm desk'), 403);
  expect('a description that is too short', await make(gina, 'ab'), 400);
  check('none of those bought anything', bought.length === 0);
  const ginaUsage = (await call(gina, 'GET', `${base}/ai/usage`)).data;
  check('usage says pictures are on, what one costs, and that a payer may order', ginaUsage.pictures.credits === 2 && ginaUsage.pictures.member === true);
  // Hari has 3 credits left this month.
  await db.MediaResearchAiUsage.create({ user_id: 'hari', feature: 'titles', model: 'x', ok: true, credits: ginaUsage.monthly_credits - 3 });
  for (const [words, status, code] of [['an empty account', 503, 'UNAVAILABLE'], ['a forbidden thing', 422, 'DECLINED'], ['a blocked scene', 422, 'DECLINED'], ['a broken scene', 502, 'BAD_GATEWAY'], ['an elsewhere scene', 502, 'BAD_GATEWAY'], ['a webpage scene', 502, 'BAD_GATEWAY'], ['a slow scene', 504, 'TIMEOUT']]) {
    const r = await make(gina, words);
    check(`${words} is refused plainly (${status})`, r.status === status && r.error.code === code && /Nothing was charged|not allowed|not available/.test(r.error.message));
  }
  check('the slow one was cancelled', bought.some((x) => x.cancelled === 'slow'));
  const ginaRows = await db.MediaResearchAiUsage.findAll({ where: { user_id: 'gina' }, raw: true });
  check('and none of them is charged', ginaRows.length === 7 && ginaRows.every((r) => !r.ok && r.credits === 0));
  const made = expect('a picture', await make(hari, 'a calm desk with a piggy bank'), 200);
  const order = bought.filter((x) => x.body).at(-1);
  check('the order carries our key, a repeat guard, 16:9 and a no-words instruction', order.auth === 'Bearer test-image-key' && /^research-picture-/.test(order.idem) && order.body.model === 'flux-schnell' && order.body.parameters.aspect_ratio === '16:9' && /piggy bank/.test(order.body.prompt) && /No words/.test(order.body.prompt));
  check('the real picture bytes come back with their kind and cost', made.media_type === 'image/jpeg' && Buffer.from(made.image, 'base64').equals(PICTURE) && made.credits_charged === 2 && made.credits_remaining === 1);
  const hariRow = await db.MediaResearchAiUsage.findOne({ where: { user_id: 'hari', feature: 'thumbnail-image' }, raw: true });
  check('the ledger records it without the picture', hariRow.feature === 'thumbnail-image' && hariRow.model === 'flux-schnell' && hariRow.credits === 2 && Number(hariRow.cost_usd) === 0.006);
  const short = await make(hari, 'another calm desk');
  check('too few credits left is said plainly and nothing is bought', short.status === 403 && /needs 2 AI credits and you have 1/.test(short.error.message) && bought.filter((x) => x.body).at(-1) === order);

  // Short clips: only the caption words travel, and only moments that really fit the video come back.
  const iris = token('iris');
  const cues = [{ s: 0, e: 5, t: 'Welcome back' }, { s: 10, e: 20, t: 'The big mistake people make' }, { s: 270, e: 290, t: 'So that is it' }];
  const moments = (who, body) => call(who, 'POST', `${base}/ai/clips`, body);
  expect('no sign-in for clips', await moments(null, { duration: 300, cues }), 401);
  expect('too few captions', await moments(iris, { duration: 300, cues: cues.slice(0, 1) }), 400);
  expect('markup in captions', await moments(iris, { duration: 300, cues: [...cues, { s: 1, e: 2, t: '<script>' }] }), 400);
  expect('a video file cannot be sent', await moments(iris, { duration: 300, cues, video: 'AAAA' }), 400);
  expect('too much text', await moments(iris, { duration: 300, cues: Array.from({ length: 250 }, (_, i) => ({ s: i, e: i + 1, t: 'x'.repeat(300) })) }), 400);
  const found = expect('moments', await moments(iris, { duration: 300, cues }), 200);
  check('impossible and repeated moments are dropped, the rest are clean and inside the video', found.moments.length === 2 && found.moments[0].title === 'The bbig/b mistake' && found.moments[1].start === 270 && found.moments[1].end === 300);
  const read = calls.at(-1).body;
  check('the AI gets the timed words and is told not to promise anything', read.messages[0].content.includes('[10-20] The big mistake people make') && /Never predict views/.test(read.system) && found.credits_charged === 1);

  // Deleting a person's research data deletes their AI history too.
  expect('erase', await call(anna, 'POST', `${base}/erase`, {}), 200);
  check('the AI history is deleted with it', (await db.MediaResearchAiUsage.count({ where: { user_id: 'anna' } })) === 0);

  // Twenty ideas: exactly twenty or nothing, clean text, grounded in the search, and charged only for a usable list.
  const ivy = token('ivy'); const jon = token('jon');
  expect('no sign-in for ideas', await call(null, 'POST', `${base}/ai/ideas`, ask), 401);
  expect('unverified cannot ask for ideas', await call(carl, 'POST', `${base}/ai/ideas`, ask), 403);
  expect('a bad mode', await call(ivy, 'POST', `${base}/ai/ideas`, { ...ask, mode: 'movies' }), 400);
  const ideas = expect('ideas', await call(ivy, 'POST', `${base}/ai/ideas`, { ...ask, mode: 'shorts' }), 200);
  check('exactly twenty ideas, each complete and free of markup', ideas.ideas.length === 20 && ideas.ideas.every((i) => i.title && i.concept && i.angle && i.audience && i.format && i.why && !/[<>]/.test(JSON.stringify(i))));
  check('hashtags all start with a hash', ideas.ideas.every((i) => i.hashtags.length === 2 && i.hashtags.every((h) => h.startsWith('#') && !/\s/.test(h))));
  check('charged by the real tokens, and the basis says no promise', ideas.credits_charged === 3 && /not a promise/.test(ideas.based_on));
  const planned = calls.at(-1).body;
  check('room for twenty ideas, Shorts only, and grounded in the real search', planned.max_tokens === 7000 && /Short/.test(planned.system) && /exactly 20/.test(planned.system) && /never promise views/i.test(planned.system) && planned.messages[0].content.includes('Video a1'));
  const fewer = await call(jon, 'POST', `${base}/ai/ideas`, { ...ask, q: 'only twelve ideas' });
  expect('twelve ideas is not enough', fewer, 502);
  expect('duplicate titles are not twenty ideas', await call(jon, 'POST', `${base}/ai/ideas`, { ...ask, q: 'duplicates here' }), 502);
  check('and nothing was charged for either', (await call(jon, 'GET', `${base}/ai/usage`)).data.remaining === 3);

  // A 30-day plan: dates fixed in code, filled into the person's own planner, charged only when complete.
  const kay = token('kay'); const lee = token('lee');
  const mySpaces = expect('workspaces', await call(kay, 'GET', `${base}/workspaces`), 200);
  const wsId = mySpaces.items.find((w) => w.personal).id;
  const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const planAsk = { ...ask, workspace_id: wsId, per_week: 3, start_on: inDays(1) };
  expect('no sign-in for a plan', await call(null, 'POST', `${base}/ai/plan30`, planAsk), 401);
  expect('unverified cannot plan', await call(carl, 'POST', `${base}/ai/plan30`, planAsk), 403);
  expect('more than 7 a week', await call(kay, 'POST', `${base}/ai/plan30`, { ...planAsk, per_week: 8 }), 400);
  expect('a start in the past', await call(kay, 'POST', `${base}/ai/plan30`, { ...planAsk, start_on: inDays(-3) }), 400);
  expect('not a real date', await call(kay, 'POST', `${base}/ai/plan30`, { ...planAsk, start_on: '2027-02-31' }), 400);
  expect("someone else's workspace", await call(lee, 'POST', `${base}/ai/plan30`, planAsk), 404);
  const callsBefore = calls.length;
  expect('a plan that is too short is refused', await call(kay, 'POST', `${base}/ai/plan30`, { ...planAsk, q: 'only a few here' }), 502);
  check('and nothing was added or charged', (await db.MediaResearchContent.count({ where: { workspace_id: wsId } })) === 0 && (await call(kay, 'GET', `${base}/ai/usage`)).data.remaining === 3 && calls.length > callsBefore);
  const plan = expect('a 30-day plan', await call(kay, 'POST', `${base}/ai/plan30`, planAsk), 201);
  check('13 ideas on the dates picked in code, none outside 30 days', plan.created === 13 && plan.items.length === 13 && plan.items[0].publish_on === inDays(1) && plan.items.at(-1).publish_on <= inDays(30) && new Set(plan.items.map((i) => i.publish_on)).size === 13);
  check('charged by the real tokens, with no promise of views', plan.credits_charged === 3 && /not a promise/.test(plan.based_on));
  const askedPlan = calls.at(-1).body;
  check('the AI is asked for exactly 13 and told not to promise', /exactly 13/.test(askedPlan.system) && /never promise views/i.test(askedPlan.system) && askedPlan.messages[0].content.includes('Video a1'));
  const planned30 = await db.MediaResearchContent.findAll({ where: { workspace_id: wsId }, order: [['publish_on', 'ASC']] });
  check('saved as ideas with a checklist, tags and clean text', planned30.length === 13 && planned30.every((i) => i.status === 'idea' && i.checklist.length === 5 && i.tags.includes('plan30') && i.tags.includes('plan30:' + inDays(1)) && !/[<>]/.test(i.title + i.notes)));
  check('formats are mixed', planned30.some((i) => i.kind === 'short') && planned30.some((i) => i.kind === 'video'));
  const progress = expect('progress', await call(kay, 'GET', `${base}/workspaces/${wsId}/plan30`), 200);
  check('progress shows 13 not started, in weeks', progress.total === 13 && progress.done === 0 && progress.percent === 0 && progress.overdue === 0 && progress.start === inDays(1) && progress.weeks.length >= 4 && progress.weeks[0].week === 1);
  expect("someone else cannot read it", await call(lee, 'GET', `${base}/workspaces/${wsId}/plan30`), 404);
  await call(kay, 'POST', `${base}/content/${planned30[0].id}/move`, { status: 'scripting' });
  expect('mark one published', await call(kay, 'POST', `${base}/content/${planned30[1].id}/move`, { status: 'published' }), 200);
  const progress2 = (await call(kay, 'GET', `${base}/workspaces/${wsId}/plan30`)).data;
  check('progress follows the planner', progress2.done === 1 && progress2.percent === 8 && progress2.by_status.scripting === 1);
  const mia = token('mia');
  const miaWs = (await call(mia, 'GET', `${base}/workspaces`)).data.items.find((w) => w.personal).id;
  const shortsPlan = expect('shorts only', await call(mia, 'POST', `${base}/ai/plan30`, { ...planAsk, workspace_id: miaWs, per_week: 1, mode: 'shorts', start_on: inDays(40) }), 201);
  check('every one is a Short', shortsPlan.created === 5 && shortsPlan.items.every((i) => i.kind === 'short'));
  check('a plan can be asked for by its start date', (await call(kay, 'GET', `${base}/workspaces/${wsId}/plan30?start=${inDays(1)}`)).data.total === 13);

  // Title check: five readings, clean text, and charged only for a complete answer.
  const ned = token('ned'); const ora = token('ora');
  const tc = { title: 'Stop overspending in 5 simple steps', q: 'stop overspending', region: 'US', language: 'en' };
  expect('no sign-in for a title check', await call(null, 'POST', `${base}/ai/title-check`, tc), 401);
  expect('unverified cannot check a title', await call(carl, 'POST', `${base}/ai/title-check`, tc), 403);
  expect('markup in a title', await call(ned, 'POST', `${base}/ai/title-check`, { ...tc, title: 'Hello <script>' }), 400);
  expect('a title that is too short', await call(ned, 'POST', `${base}/ai/title-check`, { ...tc, title: 'Hi' }), 400);
  const checked = expect('title check', await call(ned, 'POST', `${base}/ai/title-check`, tc), 200);
  check('all five readings, rated and free of markup', ['clarity', 'curiosity', 'emotion', 'readability', 'relevance'].every((a) => ['strong', 'fair', 'weak'].includes(checked.scores[a].rating) && checked.scores[a].note && !/[<>]/.test(checked.scores[a].note)));
  check('rewrites are unique and no promise is made', checked.rewrites.length === 2 && checked.rewrites[0] !== checked.rewrites[1] && /promise of views/.test(checked.based_on) && checked.peers && typeof checked.peers.sample === 'number');
  const titleAsk = calls.at(-1).body;
  check('the AI is grounded in the real search and told not to predict clicks', titleAsk.messages[0].content.includes('Video a1') && /never predict clicks/i.test(titleAsk.system));
  expect('an answer missing a reading is refused', await call(ora, 'POST', `${base}/ai/title-check`, { ...tc, title: 'A title with missing axis here' }), 502);
  expect('one rewrite is not enough', await call(ora, 'POST', `${base}/ai/title-check`, { ...tc, title: 'A title with one rewrite here' }), 502);
  check('and nothing was charged for either', (await call(ora, 'GET', `${base}/ai/usage`)).data.remaining === 3);
  const alone = expect('a title with no keyword', await call(ora, 'POST', `${base}/ai/title-check`, { title: 'Why my budget finally worked this year' }), 200);
  check('no keyword means no peer figures and no search', alone.peers === null && !calls.at(-1).body.messages[0].content.includes('Video a1'));

  fake.close();
  await db.sequelize.close();
  done();
})();
