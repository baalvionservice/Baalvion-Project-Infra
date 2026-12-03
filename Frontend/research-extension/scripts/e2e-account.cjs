// Runs the extension's real background worker (src/background.js) against a running brand-connector-service, with fake Chrome storage and a
// fetch that maps the site's addresses onto the service the way the site's rewrites do. Checks connecting, saving, the plan limit prompt,
// suggestions, disconnecting and what is (not) sent. Start the service with RESEARCH_SAVED_LIMIT=2 TRUST_PROXY_HOPS=2 on a fresh database
// (migrations 001-024), then from Backend/services/ecosystem/brand-connector-service:
//   BASE=http://localhost:3106/api/v1 node ../../../../Frontend/research-extension/scripts/e2e-account.cjs
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { token, call, expect, check, done } = require(path.resolve(process.cwd(), 'e2e/lib.js'));

const BASE = process.env.BASE || 'http://localhost:3106/api/v1';
const root = path.resolve(__dirname, '..');
let hop = 0;
const sent = [];

// The site's rewrites: /api/ext/* and /api/research/* go to the service.
const realFetch = fetch;
const fakeFetch = (url, init = {}) => {
  const u = new URL(url);
  sent.push({ host: u.host, path: u.pathname, auth: (init.headers || {}).Authorization || null, credentials: init.credentials });
  const target = u.pathname.startsWith('/api/ext/') ? `${BASE}/media/ext/research/${u.pathname.slice('/api/ext/'.length)}`
    : u.pathname.startsWith('/api/research/') ? `${BASE}/media/public/research/${u.pathname.slice('/api/research/'.length)}` : null;
  if (!target) throw new Error(`unexpected address ${url}`);
  return realFetch(target + u.search, { ...init, headers: { ...(init.headers || {}), 'X-Forwarded-For': `10.7.0.${++hop}, 9.9.9.9` } });
};

function load() {
  const store = {};
  const listeners = [];
  const chrome = {
    runtime: { id: 'ext-id', onMessage: { addListener: (fn) => listeners.push(fn) } },
    storage: { local: {
      get: async (k) => (k in store ? { [k]: store[k] } : {}),
      set: async (o) => { Object.assign(store, o); },
      remove: async (k) => { delete store[k]; },
    } },
    action: { onClicked: { addListener() {} } },
  };
  const ctx = { chrome, fetch: fakeFetch, importScripts() {}, console, URLSearchParams, AbortSignal, Date, JSON, Map, Object, Promise };
  ctx.BAALVION_CONFIG = { apiBase: 'https://research.test', siteBase: 'https://research.test' };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'src/background.js'), 'utf8'), ctx);
  const ask = (message) => new Promise((resolve) => {
    const handled = listeners[0]({ ...message }, { id: 'ext-id' }, resolve);
    if (!handled) resolve({ unhandled: true });
  });
  return { ask, store, listeners };
}

(async () => {
  const me = '/media/me/research';
  const db = require(path.resolve(process.cwd(), 'models'));
  await db.MediaResearchSetting.upsert({ key: 'trial_days', value: 0 });
  const anna = token('anna');
  const pair = async () => (await call(anna, 'POST', `${me}/extension/pair`, {})).data.code;
  const { ask, store, listeners } = load();

  const idle = await ask({ type: 'account' });
  check('not connected: nothing to show, and nothing was sent anywhere', idle.ok && idle.data === null && sent.length === 0);
  check('messages from other senders are not served', listeners[0]({ type: 'account' }, { id: 'another-extension' }, () => {}) === false);
  check('an unknown message type is ignored', (await ask({ type: 'steal-token' })).unhandled === true);
  const bad = await ask({ type: 'connect', code: 'hello' });
  check('a malformed code is refused before anything is sent', bad.ok === false && /8 letters and numbers/.test(bad.message) && sent.length === 0);
  const wrong = await ask({ type: 'connect', code: 'AAAA-AAAA' });
  check('a wrong code says so', wrong.ok === false && /not valid or has expired/.test(wrong.message) && !('deviceToken' in store));

  const code = await pair();
  const connected = await ask({ type: 'connect', code: code.toLowerCase() });
  check('connecting with a real code works and returns the account', connected.ok && connected.data.me.plan === 'free' && connected.data.me.saved_limit === 2);
  check('the token is kept in the extension only', /^bvx_/.test(store.deviceToken) && !JSON.stringify(connected).includes(store.deviceToken));
  check('everything went to the one Baalvion address, without cookies', sent.every((s) => s.host === 'research.test' && s.credentials === 'omit'));
  check('the sign-in step carried no token, later steps did', sent.find((s) => s.path.endsWith('/redeem')).auth === null && sent.filter((s) => s.path.startsWith('/api/ext/')).every((s) => /^Bearer bvx_/.test(s.auth)));

  const first = await ask({ type: 'save', q: 'budget travel', region: 'US', language: 'en' });
  check('save works', first.ok && first.data.q === 'budget travel');
  check('save checks the keyword before sending', (await ask({ type: 'save', q: 'x', region: 'US', language: 'en' })).message === 'Type a keyword of at least two letters.');
  await ask({ type: 'save', q: 'solo hiking', region: 'US', language: 'en' });
  const full = await ask({ type: 'save', q: 'third idea', region: 'US', language: 'en' });
  check('at the limit the panel gets a flag and words for an upgrade prompt', full.ok === false && full.limit === true && /on your plan/.test(full.message));
  const again = await ask({ type: 'account' });
  check('account shows usage at the limit', again.data.me.saved_used === 2 && again.data.me.saved_limit === 2);
  check('suggestions arrive with the account, from saved keywords only', again.data.suggestions.saved_total === 2 && Array.isArray(again.data.suggestions.best_openings));

  // The person removes the browser on the site: the next call notices, forgets the token, and says so.
  const devs = (await call(anna, 'GET', `${me}/extension/devices`)).data;
  expect('removed on the site', await call(anna, 'POST', `${me}/extension/devices/${devs[0].id}/remove`, {}), 200);
  const gone = await ask({ type: 'account' });
  check('a removed browser is told to reconnect, and the token is wiped', gone.ok && gone.data === null && /disconnected/i.test(gone.notice) && !('deviceToken' in store));

  // Disconnect from the extension side.
  const again2 = await ask({ type: 'connect', code: await pair() });
  check('connect again', again2.ok && !!store.deviceToken);
  const old = store.deviceToken;
  check('disconnect', (await ask({ type: 'disconnect' })).ok && !('deviceToken' in store));
  const r = await realFetch(`${BASE}/media/ext/research/me`, { headers: { Authorization: `Bearer ${old}` } });
  check('and the server no longer accepts that token', r.status === 401);

  done(); process.exit(process.exitCode || 0);
})().catch((e) => { console.error(e); process.exit(1); });
