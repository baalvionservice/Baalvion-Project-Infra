'use strict';
// Runs public/support-widget.js inside jsdom (a simulated browser) against a fake API.
// Skipped automatically where jsdom is not installed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch { /* skipped below */ }
const SKIP = JSDOM ? false : 'jsdom not installed';
const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'support-widget.js'), 'utf8');
const API = 'https://support-api.test/v1/support/public';
const settle = () => new Promise((r) => setTimeout(r, 30));

/** Load the widget on a page at `pageUrl`; `routes` maps "METHOD /path" -> response data (or {error}). */
async function load(pageUrl, routes) {
  const dom = new JSDOM(`<!doctype html><body><script src="${API}/widget.js"></script></body>`, { url: pageUrl, runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  const calls = [];
  window.fetch = async (url, init = {}) => {
    const p = String(url).replace(API, '');
    const key = `${init.method || 'GET'} ${p.split('?')[0].replace(/BV-\d+/, ':n')}`;
    calls.push({ key, url: String(url), headers: init.headers || {}, body: init.body ? JSON.parse(init.body) : null });
    const r = routes[key];
    if (!r) return { ok: false, json: async () => ({ success: false, error: { message: `no route ${key}` } }) };
    if (r.error) return { ok: false, json: async () => ({ success: false, error: { message: r.error } }) };
    return { ok: true, json: async () => ({ success: true, data: r }) };
  };
  window.eval(SRC);
  await settle();
  return { window, calls, doc: window.document };
}
const T = (name, fn) => test(name, { skip: SKIP }, fn);
const button = (doc) => doc.querySelector('.bvs-b');
const panel = (doc) => doc.querySelector('.bvs-p');

T('widget: renders nothing when the site is not registered / desk is off', async () => {
  const off = await load('https://a.test/', { 'GET /config': { enabled: false, brand: 'A' } });
  assert.equal(button(off.doc), null);
  const unknown = await load('https://a.test/', { 'GET /config': { error: 'This request did not come from a registered Baalvion site' } });
  assert.equal(button(unknown.doc), null);
});

T('widget: derives the API from its own script URL and never sends a site id', async () => {
  const { window, calls, doc } = await load('https://a.test/', { 'GET /config': { enabled: true, brand: 'Brand A' }, 'POST /tickets': { accepted: true, ticketNumber: 'BV-000007', accessToken: 'tok-abc-123' } });
  assert.ok(button(doc), 'button shown when enabled');
  assert.equal(calls[0].url, `${API}/config`);
  button(doc).click();
  const p = panel(doc);
  assert.match(p.textContent, /Contact Brand A support/);
  const set = (sel, v) => { p.querySelector(sel).value = v; };
  set('input[type=email]', 'me@customer.test'); set('textarea', 'It broke'); set('input[maxlength="500"]', 'Broken');
  p.querySelector('form').dispatchEvent(new window.Event('submit', { cancelable: true, bubbles: true }));
  await settle();
  const post = calls.find((c) => c.key === 'POST /tickets');
  assert.ok(post);
  assert.deepEqual(Object.keys(post.body).sort(), ['category', 'email', 'message', 'name', 'subject', 'website']);
  assert.equal(post.body.website, '', 'honeypot is sent empty by a real user');
  assert.match(panel(doc).textContent, /BV-000007/);
  assert.deepEqual(JSON.parse(window.localStorage.getItem('bv_support_tickets_v1')), [{ n: 'BV-000007', t: 'tok-abc-123' }]);
  assert.equal(window.document.cookie, '', 'the widget sets no cookies');
});

T('widget: the honeypot field is hidden from people and assistive tech', async () => {
  const { doc } = await load('https://a.test/', { 'GET /config': { enabled: true, brand: 'A' } });
  button(doc).click();
  const hp = panel(doc).querySelector('input.bvs-hp');
  assert.ok(hp); assert.equal(hp.getAttribute('aria-hidden'), 'true'); assert.equal(hp.getAttribute('tabindex'), '-1');
});

T('widget: server-supplied text is shown as text, never as HTML (XSS)', async () => {
  const evil = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=1</script>';
  const { window, doc } = await load('https://a.test/#bv_ticket=BV-000009&bv_token=tok-xyz', {
    'GET /config': { enabled: true, brand: 'A' },
    'GET /tickets/:n': { ticketNumber: 'BV-000009', subject: evil, status: 'open', canReply: true, canRate: false, rated: false,
      messages: [{ id: '1', from: 'support', body: evil, createdAt: new Date().toISOString() }] },
  });
  const p = panel(doc);
  assert.ok(p, 'deep link opens the ticket');
  assert.equal(p.querySelectorAll('img, script').length, 0, 'no elements were created from server text');
  assert.ok(p.textContent.includes('<img src=x'), 'the markup is displayed literally');
  assert.equal(window.__pwned, undefined);
});

T('widget: an email deep link sends the token as a header and is then removed from the address bar', async () => {
  const { window, calls } = await load('https://a.test/pricing?utm=x#bv_ticket=BV-000009&bv_token=tok-xyz', {
    'GET /config': { enabled: true, brand: 'A' },
    'GET /tickets/:n': { ticketNumber: 'BV-000009', subject: 's', status: 'open', canReply: false, canRate: false, rated: false, messages: [] },
  });
  const get = calls.find((c) => c.key === 'GET /tickets/:n');
  assert.equal(get.headers.Authorization, 'SupportToken tok-xyz');
  assert.ok(!get.url.includes('tok-xyz'), 'token is not put in the request URL');
  assert.equal(window.location.href, 'https://a.test/pricing?utm=x', 'token gone from the address bar, the page\'s own query kept');
});

T('widget: shows a rating control only when the server says the ticket can be rated', async () => {
  const route = (canRate) => ({ 'GET /config': { enabled: true, brand: 'A' }, 'GET /tickets/:n': { ticketNumber: 'BV-000010', subject: 's', status: 'resolved', canReply: true, canRate, rated: false, messages: [] } });
  const yes = await load('https://a.test/#bv_ticket=BV-000010&bv_token=t', route(true));
  assert.equal(panel(yes.doc).querySelectorAll('.bvs-r button').length, 5);
  const no = await load('https://a.test/#bv_ticket=BV-000010&bv_token=t', route(false));
  assert.equal(panel(no.doc).querySelectorAll('.bvs-r button').length, 0);
});

T('widget: a server error is shown to the customer, not swallowed', async () => {
  const { window, doc } = await load('https://a.test/', { 'GET /config': { enabled: true, brand: 'A' }, 'POST /tickets': { error: 'Too many requests from this address. Please try again later.' } });
  button(doc).click();
  const p = panel(doc);
  p.querySelector('input[type=email]').value = 'x@y.test'; p.querySelector('textarea').value = 'm'; p.querySelector('input[maxlength="500"]').value = 's';
  p.querySelector('form').dispatchEvent(new window.Event('submit', { cancelable: true, bubbles: true }));
  await settle();
  assert.match(panel(doc).querySelector('.bvs-e').textContent, /Too many requests/);
});

T('widget: loading it twice does not mount two buttons', async () => {
  const { window, doc } = await load('https://a.test/', { 'GET /config': { enabled: true, brand: 'A' } });
  window.eval(SRC); await settle();
  assert.equal(doc.querySelectorAll('.bvs-b').length, 1);
});

T('widget: an expired or revoked link is forgotten by the browser and explained to the customer', async () => {
  const { window, doc } = await load('https://a.test/#bv_ticket=BV-000011&bv_token=old-token-value-123', {
    'GET /config': { enabled: true, brand: 'A' },
    'GET /tickets/:n': { error: 'Ticket not found' },
  });
  assert.match(panel(doc).textContent, /no longer valid/);
  assert.match(panel(doc).textContent, /most recent email/);
  assert.deepEqual(JSON.parse(window.localStorage.getItem('bv_support_tickets_v1')), [], 'the dead token is not kept');
});

T('widget: a limited (web form) view says replies come through the emailed link', async () => {
  const { doc } = await load('https://a.test/#bv_ticket=BV-000012&bv_token=t', { 'GET /config': { enabled: true, brand: 'A' },
    'GET /tickets/:n': { ticketNumber: 'BV-000012', subject: 's', status: 'open', canReply: true, canRate: false, rated: false, repliesByEmail: true, messages: [] } });
  assert.match(panel(doc).textContent, /only through the link we email to you/);
});

T('widget: a link opened while the page is already loaded is picked up and removed', async () => {
  const { window, calls } = await load('https://a.test/app', { 'GET /config': { enabled: true, brand: 'A' },
    'GET /tickets/:n': { ticketNumber: 'BV-000013', subject: 's', status: 'open', canReply: false, canRate: false, rated: false, messages: [] } });
  window.location.hash = 'bv_ticket=BV-000013&bv_token=later-token';
  await settle(); await settle();
  assert.equal(calls.find((c) => c.key === 'GET /tickets/:n').headers.Authorization, 'SupportToken later-token');
  assert.equal(window.location.href, 'https://a.test/app');
});
