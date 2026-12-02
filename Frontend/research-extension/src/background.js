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

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !message || message.type !== 'explore') return false;
  explore(message).then(reply);
  return true;
});

// The toolbar button opens or closes the panel on the current page.
chrome.action.onClicked.addListener((tab) => {
  if (tab && tab.id !== undefined) chrome.tabs.sendMessage(tab.id, { type: 'toggle' }).catch(() => {});
});
