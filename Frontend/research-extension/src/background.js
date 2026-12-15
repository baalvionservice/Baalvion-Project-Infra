// Talks to the research service for the page scripts. Page scripts cannot call it directly (cross-site rules), and keeping it here
// means the page never sees anything but the finished answer. Only this extension's own scripts may ask.
importScripts('config.js');

const KEEP_MS = 10 * 60 * 1000;
const saved = new Map();

function valid({ q, region, language }) {
  return typeof q === 'string' && q.trim().length >= 2 && q.length <= 80
    && /^[A-Z]{2}$/.test(region) && /^[a-z]{2,3}$/.test(language);
}

async function explore({ q, region, language }) {
  if (!valid({ q, region, language })) return { ok: false, message: 'Type a keyword of at least two letters.' };
  const key = `${q.toLowerCase().trim()}|${region}|${language}`;
  const hit = saved.get(key);
  if (hit && Date.now() - hit.at < KEEP_MS) return { ok: true, data: hit.data };
  try {
    const res = await fetch(`${BAALVION_CONFIG.apiBase}/api/research/explore?${new URLSearchParams({ q, region, language })}`, { credentials: 'omit' });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body || !body.success) return { ok: false, message: (body && body.error && body.error.message) || 'Something went wrong. Please try again.', busy: res.status === 429 || res.status === 503 };
    saved.set(key, { at: Date.now(), data: body.data });
    if (saved.size > 50) saved.delete(saved.keys().next().value);
    return { ok: true, data: body.data };
  } catch {
    return { ok: false, message: 'Could not reach Baalvion Research. Check your connection and try again.' };
  }
}

// ---- the connected account ----
// The device token lives only in this worker's storage; page scripts never see it. It is sent only to the Baalvion Research address,
// only when the person presses something (open the panel while connected, save, connect, disconnect). Nothing runs in the background.
const TOKEN_KEY = 'deviceToken';
const getToken = async () => (await chrome.storage.local.get(TOKEN_KEY))[TOKEN_KEY] || '';
const setToken = (token) => (token ? chrome.storage.local.set({ [TOKEN_KEY]: token }) : chrome.storage.local.remove(TOKEN_KEY));

async function account(method, path, body, { auth = true } = {}) {
  const token = auth ? await getToken() : '';
  if (auth && !token) return { ok: false, signedOut: true };
  try {
    const res = await fetch(`${BAALVION_CONFIG.apiBase}${path}`, {
      method, credentials: 'omit',
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => null);
    if (res.status === 401 && auth) { await setToken(''); return { ok: false, signedOut: true, message: 'This browser was disconnected. Connect it again.' }; }
    if (!res.ok || !json || !json.success) {
      const error = (json && json.error) || {};
      return { ok: false, message: error.message || 'Something went wrong. Please try again.', code: error.code, limit: error.code === 'LIMIT' };
    }
    return { ok: true, data: json.data };
  } catch {
    return { ok: false, message: 'Could not reach Baalvion Research. Check your connection and try again.' };
  }
}

// Niches for one country, from the same public site answers the website's boards use. Nothing about the person is sent, only the country.
async function niche({ region }) {
  if (!/^[A-Z]{2}$/.test(region)) return { ok: false, message: 'Choose a country.' };
  try {
    const get = async (name) => {
      const res = await fetch(`${BAALVION_CONFIG.apiBase}/api/research/${name}?${new URLSearchParams({ region })}`, { credentials: 'omit' });
      const body = await res.json().catch(() => null);
      return res.ok && body && body.success ? body.data : null;
    };
    const [rising, niches, outliers] = await Promise.all([get('rising'), get('niches'), get('outliers')]);
    if (!rising && !niches && !outliers) return { ok: false, message: 'Could not read niches just now. Please try again.' };
    return { ok: true, data: { rising, niches, outliers } };
  } catch {
    return { ok: false, message: 'Could not reach Baalvion Research. Check your connection and try again.' };
  }
}

// How one public channel posts, from its latest videos. Only the channel id is sent.
async function pattern({ channel }) {
  if (typeof channel !== 'string' || !/^UC[\w-]{22}$/.test(channel)) return { ok: false, message: 'That channel could not be read.' };
  try {
    const res = await fetch(`${BAALVION_CONFIG.apiBase}/api/research/channel-patterns?${new URLSearchParams({ channel })}`, { credentials: 'omit' });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body || !body.success) return { ok: false, message: (body && body.error && body.error.message) || 'Could not read this channel just now.' };
    return { ok: true, data: body.data };
  } catch {
    return { ok: false, message: 'Could not reach Baalvion Research. Check your connection and try again.' };
  }
}

const handlers = {
  explore,
  niche,
  pattern,
  // The summary shown when the panel opens. Without a token nothing is sent anywhere.
  async account() {
    if (!(await getToken())) return { ok: true, data: null };
    const [me, ideas] = await Promise.all([account('GET', '/api/ext/me'), account('GET', '/api/ext/suggestions')]);
    if (!me.ok) return me.signedOut ? { ok: true, data: null, notice: me.message } : me;
    return { ok: true, data: { me: me.data, suggestions: ideas.ok ? ideas.data : null } };
  },
  async connect({ code }) {
    const clean = String(code || '').toUpperCase().replace(/[\s-]/g, '');
    if (!/^[A-HJ-NP-Z2-9]{8}$/.test(clean)) return { ok: false, message: 'That does not look like a code. It has 8 letters and numbers, like ABCD-2345.' };
    const got = await account('POST', '/api/research/extension/redeem', { code: clean, label: 'Browser extension' }, { auth: false });
    if (!got.ok) return got;
    await setToken(got.data.token);
    return handlers.account();
  },
  // The keywords this person already tracks, to show how a score has moved. Only when connected.
  async savedlist() {
    if (!(await getToken())) return { ok: true, data: null };
    const got = await account('GET', '/api/ext/saved');
    return got.ok ? { ok: true, data: { items: (got.data.items || []).map((i) => ({ q: i.q, region: i.region, language: i.language, score: i.score, change: i.change })) } } : got;
  },
  // The person's own channel in a few numbers, for the "your channel vs this keyword" panel. Only when connected.
  async channel() {
    if (!(await getToken())) return { ok: true, data: null };
    const got = await account('GET', '/api/ext/channel');
    return got.ok ? { ok: true, data: got.data } : got;
  },
  // Whether AI is part of this plan, and whether it is switched on. Only when connected.
  async aiusage() {
    if (!(await getToken())) return { ok: true, data: null };
    const got = await account('GET', '/api/ext/ai/usage');
    return got.ok ? { ok: true, data: { enabled: got.data.enabled, locked: got.data.locked, remaining: got.data.remaining } } : got;
  },
  // Video ideas for a keyword, built from its real search result. A Pro feature: the server refuses it on plans without AI.
  async ideas({ q, region, language }) {
    if (!valid({ q, region, language })) return { ok: false, message: 'Type a keyword of at least two letters.' };
    const got = await account('POST', '/api/ext/ai/ideas', { q, region, language, mode: 'any' });
    return got.ok ? { ok: true, data: got.data } : { ...got, locked: got.code === 'PLAN_REQUIRED' };
  },
  // Sends the title and keyword the person chose to improve, and nothing else. A Pro feature: the server refuses it on plans without AI.
  async titlecheck({ title, q, region, language }) {
    if (typeof title !== 'string' || title.trim().length < 5 || title.length > 100) return { ok: false, message: 'Type a title of at least 5 characters.' };
    const body = { title: title.trim(), region, language };
    if (valid({ q, region, language })) body.q = q;
    const got = await account('POST', '/api/ext/ai/title-check', body);
    return got.ok ? { ok: true, data: got.data } : { ...got, locked: got.code === 'PLAN_REQUIRED' };
  },
  async save({ q, region, language }) {
    if (!valid({ q, region, language })) return { ok: false, message: 'Type a keyword of at least two letters.' };
    const got = await account('POST', '/api/ext/saved', { q, region, language });
    return got.ok ? { ok: true, data: got.data } : got;
  },
  async disconnect() {
    await account('POST', '/api/ext/disconnect', {}); // tell the server; the token is forgotten here either way
    await setToken('');
    return { ok: true };
  },
};

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !message || !Object.prototype.hasOwnProperty.call(handlers, message.type)) return false;
  handlers[message.type](message).then(reply);
  return true;
});

// The toolbar button opens or closes the panel on the current page.
chrome.action.onClicked.addListener((tab) => {
  if (tab && tab.id !== undefined) chrome.tabs.sendMessage(tab.id, { type: 'toggle' }).catch(() => {});
});
