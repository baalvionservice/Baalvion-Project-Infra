// Security probes across every research route. Start with TRUST_PROXY_HOPS=2 on a database with all migrations applied.
const { token, call, expect, check, done } = require('./lib');

const BASE = process.env.BASE;
const origin = new URL(BASE).origin;
let ip = 0;
const net = () => ({ 'X-Forwarded-For': `10.8.${Math.floor(++ip / 250)}.${(ip % 250) + 1}, 9.9.9.9` });
const routesOf = (router) => router.stack.filter((l) => l.route).flatMap((l) => Object.keys(l.route.methods).map((m) => ({ method: m.toUpperCase(), path: l.route.path })));

(async () => {
  const account = routesOf(require('../routes/mediaResearchAccountRoutes'));
  const ext = routesOf(require('../routes/mediaExtensionRoutes'));
  const ops = routesOf(require('../routes/mediaOpsRoutes')).filter((r) => r.path.startsWith('/staff/research'));
  const fill = (p) => p.replace(/:[A-Za-z]+/g, '1');
  console.log(`probing ${account.length} account, ${ext.length} extension and ${ops.length} staff routes`);

  // 1. Every route refuses an anonymous caller and a garbage token, with a 401 and never a 5xx.
  for (const group of [['me', '/media/me/research', account], ['ext', '/media/ext/research', ext], ['staff', '/media', ops]]) {
    const [name, prefix, list] = group;
    for (const r of list) {
      const url = prefix + fill(r.path);
      const anon = await call(null, r.method, url, r.method === 'GET' ? undefined : {}, net());
      check(`${name} ${r.method} ${r.path} anonymous gets 401 (got ${anon.status})`, anon.status === 401);
      const bad = await call('not.a.jwt', r.method, url, r.method === 'GET' ? undefined : {}, net());
      check(`${name} ${r.method} ${r.path} garbage token gets 401 (got ${bad.status})`, bad.status === 401);
    }
  }
  // 2. A user token is not a device token, and the other way round.
  const kim = token('kim');
  check('extension routes refuse a normal user token', (await call(kim, 'GET', '/media/ext/research/me', undefined, net())).status === 401);
  // 3. Ordinary members cannot reach any staff route.
  for (const r of ops) {
    const res = await call(kim, r.method, '/media' + fill(r.path), r.method === 'GET' ? undefined : {}, net());
    check(`staff ${r.method} ${r.path} refuses a member (got ${res.status})`, res.status === 403);
  }
  // 4. Malformed input never causes a 5xx.
  const raw = (method, url, body, headers = {}) => fetch(BASE + url, { method, headers: { Authorization: `Bearer ${kim}`, 'Content-Type': 'application/json', ...net(), ...headers }, body });
  check('malformed JSON is a 400', (await raw('POST', '/media/me/research/saved', '{not json')).status === 400);
  check('oversized body is a 413', (await raw('POST', '/media/me/research/saved', JSON.stringify({ q: 'x'.repeat(1_200_000) }))).status === 413);
  for (const id of ['abc', '1;drop table x', '1 OR 1=1', '-1', '99999999999999999999', '%00', '../../etc/passwd']) {
    for (const path of ['/saved/', '/tracked/', '/channels/', '/risk/reports/', '/content/', '/business/invoices/']) {
      const r = await call(kim, 'GET', `/media/me/research${path}${encodeURIComponent(id)}`, undefined, net());
      check(`GET ${path}${id} is a clean 400/404 (got ${r.status})`, r.status === 400 || r.status === 404);
    }
  }
  for (const body of [[], 'x', null, { q: { $ne: 1 } }, { q: ['a'] }, { q: 'a'.repeat(5000) }]) {
    const r = await raw('POST', '/media/me/research/saved', JSON.stringify(body));
    check(`odd body ${JSON.stringify(body).slice(0, 30)} is a 4xx (got ${r.status})`, r.status >= 400 && r.status < 500);
  }
  // 5. Share tokens: any shape of guess is the same 404, never a 5xx.
  for (const t of ['x', 'a'.repeat(300), '%00', "' OR '1'='1", '..%2f..%2fetc', 'ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ']) {
    const r = await call(null, 'GET', `/media/public/research/shared/${t}`, undefined, net());
    check(`shared token ${t.slice(0, 20)} is 404 (got ${r.status})`, r.status === 404);
  }
  // 6. The payment webhook trusts only a valid signature on the raw body.
  const hook = (headers, body = '{"event":"subscription.activated","payload":{}}') => fetch(BASE + '/media/public/research/billing/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', ...net(), ...headers }, body });
  check('webhook without a signature is refused', (await hook({})).status >= 400 && (await hook({})).status < 500);
  check('webhook with a wrong signature is refused', (await hook({ 'x-razorpay-signature': 'deadbeef' })).status >= 400);
  // 7. CORS: a page on another origin gets no permission.
  const pre = await fetch(BASE + '/media/me/research/plan', { method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'GET', ...net() } });
  check('a foreign origin is not allowed by CORS', !pre.headers.get('access-control-allow-origin') || pre.headers.get('access-control-allow-origin') !== 'https://evil.example');
  const withOrigin = await call(kim, 'GET', '/media/me/research/plan', undefined, { Origin: 'https://evil.example', ...net() });
  check('responses do not echo a foreign origin', withOrigin.headers.get('access-control-allow-origin') !== 'https://evil.example' && withOrigin.headers.get('access-control-allow-origin') !== '*');
  // 8. Security headers and no framework banner.
  const h = (await call(null, 'GET', '/media/public/research/plans', undefined, net())).headers;
  check('nosniff', h.get('x-content-type-options') === 'nosniff');
  check('no x-powered-by', !h.get('x-powered-by'));
  check('hsts present', Boolean(h.get('strict-transport-security')));
  check('rate limit headers present', Boolean(h.get('ratelimit') || h.get('ratelimit-limit') || h.get('x-ratelimit-limit')));
  // 9. Errors do not leak internals.
  const err = await call(kim, 'POST', '/media/me/research/saved', { q: '' }, net());
  check('validation errors carry no stack or sql', !JSON.stringify(err).match(/at .*\.js|SequelizeDatabaseError|select .* from/i));
  // 10. The per-route rate limits really bite (same address, public search, 30 a minute).
  let limited = 0; const same = { 'X-Forwarded-For': '10.99.99.99, 9.9.9.9' };
  for (let i = 0; i < 12; i += 1) if ((await call(null, 'POST', '/media/public/research/extension/redeem', { code: 'ABCDEFGH' }, same)).status === 429) limited += 1;
  check('code redemption is throttled after 8 tries', limited >= 3);
  done();
  process.exit();
})();
