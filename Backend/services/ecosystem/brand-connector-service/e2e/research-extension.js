// Browser-extension pairing and the small API a paired extension may use. Start the service with RESEARCH_SAVED_LIMIT=2 and TRUST_PROXY_HOPS=2 on a
// fresh database with migrations 001-024.
const crypto = require('crypto');
const { token, call, expect, check, done } = require('./lib');

let ipn = 0;
const net = () => ({ 'X-Forwarded-For': `10.9.0.${++ipn}, 9.9.9.9` }); // the code-swap route allows 8 tries a minute per connection
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

(async () => {
  const db = require('../models');
  const me = '/media/me/research'; const ex = '/media/ext/research'; const pub = '/media/public/research';
  await db.MediaResearchSetting.upsert({ key: 'trial_days', value: 0 });
  const anna = token('anna'); const carl = token('carl', ['member'], { email_verified: false });
  const redeem = (code, label) => call(null, 'POST', `${pub}/extension/redeem`, { code, ...(label ? { label } : {}) }, net());
  const pair = async (who) => expect('pair', await call(who, 'POST', `${me}/extension/pair`, {}), 201);
  const ext = (tok, method, path, body) => call(tok, method, `${ex}${path}`, body);

  // ---- pairing ----
  expect('pairing needs sign-in', await call(null, 'POST', `${me}/extension/pair`, {}), 401);
  const p1 = await pair(anna);
  check('the code is short, easy to read and expires', /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(p1.code) && p1.minutes === 10);
  check('only its hash is stored', !(await db.MediaResearchExtensionCode.findByPk(p1.code.replace('-', ''))) && (await db.MediaResearchExtensionCode.count({ where: { code_hash: sha(p1.code.replace('-', '')) } })) === 1);
  expect('empty code', await redeem(''), 400);
  expect('malformed code', await redeem('hello'), 400);
  expect('a guess', await redeem('AAAA-AAAA'), 400);
  expect('extra fields are refused', await call(null, 'POST', `${pub}/extension/redeem`, { code: p1.code, admin: true }, net()), 400);
  const r1 = expect('redeem (typed in lower case, with the dash)', await redeem(p1.code.toLowerCase(), 'Chrome on laptop'), 201);
  check('a token comes back, shaped like ours but not a login token', /^bvx_[A-Za-z0-9_-]{43}$/.test(r1.token) && r1.token.split('.').length === 1 && !!r1.expires_at);
  check('the database holds only its hash', (await db.MediaResearchExtensionToken.count({ where: { token_hash: sha(r1.token) } })) === 1 && !JSON.stringify(await db.MediaResearchExtensionToken.findAll({ raw: true })).includes(r1.token));
  expect('a code works once', await redeem(p1.code), 400);
  const expired = await pair(anna);
  await db.MediaResearchExtensionCode.update({ expires_at: new Date(Date.now() - 1000) }, { where: { code_hash: sha(expired.code.replace('-', '')) } });
  expect('an expired code', await redeem(expired.code), 400);
  const live = [];
  for (let i = 0; i < 3; i += 1) live.push(await pair(anna));
  expect('no more than three unused codes at once', await call(anna, 'POST', `${me}/extension/pair`, {}), 429);

  // ---- what the token can and cannot do ----
  const t = r1.token;
  expect('no token', await ext(null, 'GET', '/me'), 401);
  expect('not our shape', await ext('abc', 'GET', '/me'), 401);
  expect('a sign-in token is not a device token', await ext(anna, 'GET', '/me'), 401);
  expect('a made-up device token', await ext(`bvx_${'A'.repeat(43)}`, 'GET', '/me'), 401);
  const m = expect('me', await ext(t, 'GET', '/me'), 200);
  check('plan, limit and where to upgrade', m.plan === 'free' && m.saved_limit === 2 && m.saved_used === 0 && m.verified === true && /\/plan$/.test(m.upgrade_url) && m.features.ai === true);
  expect('the device token is not a login for the account API', await call(t, 'GET', `${me}/plan`), 401);
  expect('nor for staff', await call(t, 'GET', '/media/staff/research/health'), 401);
  expect('nor for billing', await call(t, 'POST', `${me}/billing/checkout`, { plan: 'creator' }), 401);
  expect('and no other route is reachable with it', await ext(t, 'GET', '/export'), 401);
  const s1 = expect('save a keyword', await ext(t, 'POST', '/saved', { q: 'budget travel', region: 'US', language: 'en' }), 201);
  check('it is saved on the account', s1.q === 'budget travel' && (await call(anna, 'GET', `${me}/saved`)).data.items.length === 1);
  expect('saving again changes nothing', await ext(t, 'POST', '/saved', { q: 'Budget  Travel', region: 'US', language: 'en' }), 200);
  expect('markup is refused', await ext(t, 'POST', '/saved', { q: '<script>', region: 'US', language: 'en' }), 400);
  expect('a second keyword', await ext(t, 'POST', '/saved', { q: 'solo hiking', region: 'US', language: 'en' }), 201);
  const lim = await ext(t, 'POST', '/saved', { q: 'third one', region: 'US', language: 'en' });
  check('the plan limit is enforced for the extension too, with words an upgrade prompt can use', lim.status === 409 && lim.error.code === 'LIMIT' && /on your plan/.test(lim.error.message));
  const list = expect('list', await ext(t, 'GET', '/saved'), 200);
  check('the extension sees only its own account, with the limit', list.items.length === 2 && list.limit === 2);
  expect('other people see none of it', await call(token('ben'), 'GET', `${me}/saved`), 200);
  check('ben has nothing', (await call(token('ben'), 'GET', `${me}/saved`)).data.items.length === 0);

  // ---- suggestions come only from the person own saved keywords ----
  const rows = await db.MediaResearchSaved.findAll({ where: { user_id: 'anna' }, order: [['id', 'ASC']] });
  const at = (d) => new Date(Date.now() - d * 86400000);
  await db.MediaResearchSavedCheck.bulkCreate([
    { saved_id: rows[0].id, checked_at: at(10), score: 40, small_wins: 2, median_views: 1000 }, { saved_id: rows[0].id, checked_at: at(1), score: 70, small_wins: 5, median_views: 3000 },
    { saved_id: rows[1].id, checked_at: at(20), score: 55, small_wins: 3, median_views: 2000 },
  ]);
  const sg = expect('suggestions', await ext(t, 'GET', '/suggestions'), 200);
  check('best openings first, improvement shown', sg.best_openings[0].q === 'budget travel' && sg.best_openings[0].score === 70 && sg.best_openings[0].change === 30 && sg.improving[0].q === 'budget travel');
  check('stale keywords are counted and the note says what it is based on', sg.needing_a_fresh_check === 1 && /only on keywords you saved/.test(sg.note) && sg.saved_total === 2);
  const bt = await redeem((await pair(token('ben'))).code);
  check('another account gets no suggestions from this one', JSON.stringify(expect('ben suggestions', await ext(bt.data.token, 'GET', '/suggestions'), 200)).indexOf('travel') === -1);

  // ---- unverified accounts ----
  const ct = (await redeem((await pair(carl)).code)).data.token;
  check('an unverified account still connects, and says so', (await ext(ct, 'GET', '/me')).data.verified === false);
  expect('but cannot save (same rule as the site)', await ext(ct, 'POST', '/saved', { q: 'something', region: 'US', language: 'en' }), 403);

  // ---- devices ----
  const dv = expect('devices', await call(anna, 'GET', `${me}/extension/devices`), 200);
  check('the site lists connected browsers without secrets', dv.length === 1 && dv[0].label === 'Chrome on laptop' && !JSON.stringify(dv).includes('bvx_') && !JSON.stringify(dv).includes('hash'));
  expect('someone else cannot remove it', await call(carl, 'POST', `${me}/extension/devices/${dv[0].id}/remove`, {}), 404);
  expect('the owner removes it', await call(anna, 'POST', `${me}/extension/devices/${dv[0].id}/remove`, {}), 200);
  expect('the token stops working at once', await ext(t, 'GET', '/me'), 401);
  expect('removing it twice', await call(anna, 'POST', `${me}/extension/devices/${dv[0].id}/remove`, {}), 404);

  // ---- limits on devices, expiry, suspension, disconnect ----
  const tokens = [];
  for (const c of live.slice(0, 3)) tokens.push((await expect('redeem', await redeem(c.code), 201)).token);
  for (let i = 0; i < 2; i += 1) tokens.push((await expect('redeem more', await redeem((await pair(anna)).code), 201)).token);
  expect('five browsers is the most', await call(anna, 'POST', `${me}/extension/pair`, {}), 409);
  await db.MediaResearchExtensionToken.update({ expires_at: new Date(Date.now() - 1000) }, { where: { token_hash: sha(tokens[0]) } });
  expect('an expired token', await ext(tokens[0], 'GET', '/me'), 401);
  const spare = await pair(anna);
  expect('block anna', await call(token('boss', ['super_admin']), 'POST', '/staff', { user_id: 'pm1', display_name: 'Manager', role: 'creator_manager' }), 201);
  expect('suspend', await call(token('pm1'), 'POST', '/media/staff/research/users/anna/block', { reason: 'abuse of the service' }), 200);
  expect('a suspended account is locked out of the extension', await ext(tokens[1], 'GET', '/me'), 403);
  expect('and cannot connect a new browser', await redeem(spare.code), 403);
  expect('reinstate', await call(token('pm1'), 'POST', '/media/staff/research/users/anna/unblock', {}), 200);
  expect('works again', await ext(tokens[1], 'GET', '/me'), 200);
  expect('the extension can disconnect itself', await ext(tokens[1], 'POST', '/disconnect', {}), 200);
  expect('and is then signed out', await ext(tokens[1], 'GET', '/me'), 401);

  // ---- channel summary and AI title help (0.4) ----
  const noChannel = expect('channel summary without a connected channel', await ext(tokens[2], 'GET', '/channel'), 200);
  check('says no channel is connected', noChannel.connected === false);
  expect('the channel summary needs a device token', await ext(null, 'GET', '/channel'), 401);
  const aiPlan = expect('ai status', await ext(tokens[2], 'GET', '/ai/usage'), 200);
  check('free plan sees AI as locked', aiPlan.locked === true && aiPlan.monthly_credits === 0);
  const refused = await ext(tokens[2], 'POST', '/ai/title-check', { title: 'How to stop overspending in a week' });
  check('AI title help is refused on a plan without AI, before any work', refused.status === 403 && refused.error && refused.error.code === 'PLAN_REQUIRED');
  expect('AI title help needs a device token', await ext(null, 'POST', '/ai/title-check', { title: 'How to stop overspending' }), 401);
  expect('the extension still cannot reach the rest of the AI tools', await ext(tokens[2], 'POST', '/ai/coach', {}), 401);

  // ---- privacy: export and erase ----
  const mine = expect('export', await call(anna, 'GET', `${me}/export`), 200);
  check('the export lists connected browsers, never tokens', Array.isArray(mine.connected_browsers) && mine.connected_browsers.length >= 3 && !JSON.stringify(mine).includes('bvx_') && !JSON.stringify(mine.connected_browsers).includes('token_hash'));
  expect('erase', await call(anna, 'POST', `${me}/erase`, {}, net()), 200);
  expect('erased accounts lose their device tokens', await ext(tokens[2], 'GET', '/me'), 401);
  check('and nothing is left', (await db.MediaResearchExtensionToken.count({ where: { user_id: 'anna' } })) === 0 && (await db.MediaResearchExtensionCode.count({ where: { user_id: 'anna' } })) === 0);

  done(); process.exit(process.exitCode || 0);
})().catch((e) => { console.error(e); process.exit(1); });
