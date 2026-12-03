/*
 * Baalvion support widget — one <script> tag for any Baalvion site.
 *
 *   <script src="https://<admin-service host>/v1/support/public/widget.js" defer></script>
 *
 * The brand is NOT configured here. The browser sends this page's Origin with every request,
 * and the server resolves it against the site registry (@baalvion/sites). A site that is not
 * registered, or whose desk is not enabled, shows nothing at all.
 *
 * No framework, no dependencies. All server text is written with textContent (never innerHTML).
 */
(function () {
  'use strict';
  if (window.__bvSupportLoaded) return;
  window.__bvSupportLoaded = true;

  var script = document.currentScript || (function () {
    var s = document.querySelectorAll('script[src*="support/public/widget.js"]');
    return s[s.length - 1];
  })();
  if (!script || !script.src) return;
  // The API lives next to this file, wherever the gateway publishes it (any path prefix works):
  //   <base>/widget.js  ->  <base>/config, <base>/tickets ...
  var API = script.src.split('#')[0].split('?')[0].replace(/\/widget\.js$/, '');
  if (API === script.src) return;
  var STORE = 'bv_support_tickets_v1';
  var cfg = null;

  function el(tag, props, kids) {
    var n = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      if (k === 'text') n.textContent = props[k];
      else if (k === 'class') n.className = props[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), props[k]);
      else n.setAttribute(k, props[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function load() { try { return JSON.parse(localStorage.getItem(STORE) || '[]'); } catch (e) { return []; } }
  function save(list) { try { localStorage.setItem(STORE, JSON.stringify(list.slice(0, 10))); } catch (e) { /* storage blocked */ } }

  function call(method, path, body, token) {
    var headers = { 'Content-Type': 'application/json' };
    // Authorization, not a custom header: proxies, CDNs and error reporters redact it by default.
    if (token) headers.Authorization = 'SupportToken ' + token;
    return fetch(API + path, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok || !j.success) throw new Error((j.error && j.error.message) || 'Something went wrong'); return j.data; }); });
  }

  var css = '.bvs-b{position:fixed;right:20px;bottom:20px;z-index:2147483000;font:600 14px system-ui,sans-serif;padding:12px 18px;border:0;border-radius:999px;background:#111;color:#fff;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.25)}' +
    '.bvs-p{position:fixed;right:20px;bottom:76px;z-index:2147483000;width:min(380px,calc(100vw - 40px));max-height:min(620px,calc(100vh - 100px));overflow:auto;background:#fff;color:#111;border:1px solid #ddd;border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.25);font:14px/1.45 system-ui,sans-serif;padding:16px}' +
    '.bvs-p,.bvs-p *{box-sizing:border-box}' +
    '.bvs-p h2{margin:0 0 8px;font-size:16px}.bvs-p label{display:block;margin:10px 0 4px;font-weight:600;font-size:12px}' +
    '.bvs-p input,.bvs-p textarea,.bvs-p select{width:100%;box-sizing:border-box;padding:8px;border:1px solid #bbb;border-radius:6px;font:inherit;background:#fff;color:#111}' +
    '.bvs-p textarea{min-height:90px;resize:vertical}.bvs-p button.bvs-go{margin-top:12px;padding:9px 14px;border:0;border-radius:6px;background:#111;color:#fff;font-weight:600;cursor:pointer}' +
    '.bvs-p button:disabled{opacity:.6}.bvs-e{color:#b00020;margin-top:8px}.bvs-m{margin:8px 0;padding:8px;border-radius:8px;background:#f2f2f2;white-space:pre-wrap;word-wrap:break-word}' +
    '.bvs-m.you{background:#e8f0fe}.bvs-s{font-size:11px;color:#666}.bvs-hp{position:absolute;left:-9999px;opacity:0;height:0;width:0}' +
    '.bvs-l{background:none;border:0;color:#06c;cursor:pointer;padding:0;font:inherit;text-decoration:underline}.bvs-r button{font-size:20px;background:none;border:0;cursor:pointer}';

  var panel, btn;
  function close() { if (panel) { panel.remove(); panel = null; } }
  function open(render) {
    close();
    panel = el('div', { class: 'bvs-p', role: 'dialog', 'aria-label': 'Support' });
    document.body.appendChild(panel);
    render(panel);
  }
  function err(root, msg) {
    var old = root.querySelector('.bvs-e'); if (old) old.remove();
    root.appendChild(el('div', { class: 'bvs-e', role: 'alert', text: msg }));
  }

  function viewForm(root) {
    root.textContent = '';
    root.appendChild(el('h2', { text: 'Contact ' + cfg.brand + ' support' }));
    var f = {
      name: el('input', { type: 'text', maxlength: '200', autocomplete: 'name' }),
      email: el('input', { type: 'email', maxlength: '254', autocomplete: 'email', required: 'required' }),
      subject: el('input', { type: 'text', maxlength: '500', required: 'required' }),
      category: el('select'),
      message: el('textarea', { maxlength: '20000', required: 'required' }),
      website: el('input', { type: 'text', tabindex: '-1', autocomplete: 'off', class: 'bvs-hp', 'aria-hidden': 'true' })
    };
    [['other', 'General'], ['billing', 'Billing'], ['technical', 'Technical'], ['account', 'Account'], ['security', 'Security'], ['feature_request', 'Feature request'], ['abuse', 'Report abuse']]
      .forEach(function (c) { f.category.appendChild(el('option', { value: c[0], text: c[1] })); });
    var go = el('button', { class: 'bvs-go', type: 'submit', text: 'Send' });
    var form = el('form', { novalidate: 'novalidate' }, [
      el('label', { text: 'Your name' }), f.name, el('label', { text: 'Email' }), f.email,
      el('label', { text: 'Subject' }), f.subject, el('label', { text: 'Topic' }), f.category,
      el('label', { text: 'How can we help?' }), f.message, f.website, go]);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      go.disabled = true;
      call('POST', '/tickets', { name: f.name.value, email: f.email.value, subject: f.subject.value, category: f.category.value, message: f.message.value, website: f.website.value })
        .then(function (d) {
          if (d.ticketNumber) { var l = load().filter(function (t) { return t.n !== d.ticketNumber; }); l.unshift({ n: d.ticketNumber, t: d.accessToken }); save(l); }
          root.textContent = '';
          root.appendChild(el('h2', { text: 'Request received' }));
          root.appendChild(el('p', { text: d.ticketNumber ? 'Your reference is ' + d.ticketNumber + '. We will reply by email.' : 'Thank you. We will be in touch.' }));
          if (d.ticketNumber) root.appendChild(el('button', { class: 'bvs-l', text: 'View this request', onclick: function () { viewTicket(root, d.ticketNumber, d.accessToken); } }));
        })
        .catch(function (x) { go.disabled = false; err(form, x.message); });
    });
    root.appendChild(form);
    var mine = load();
    if (mine.length) root.appendChild(el('p', { class: 'bvs-s' }, [el('button', { class: 'bvs-l', text: 'View my earlier requests', onclick: function () { viewList(root); } })]));
  }

  function viewList(root) {
    root.textContent = '';
    root.appendChild(el('h2', { text: 'Your requests' }));
    load().forEach(function (t) { root.appendChild(el('p', {}, [el('button', { class: 'bvs-l', text: t.n, onclick: function () { viewTicket(root, t.n, t.t); } })])); });
    root.appendChild(el('button', { class: 'bvs-l', text: 'New request', onclick: function () { viewForm(root); } }));
  }

  function viewTicket(root, number, token) {
    root.textContent = '';
    root.appendChild(el('p', { text: 'Loading…' }));
    call('GET', '/tickets/' + encodeURIComponent(number), null, token).then(function (t) {
      root.textContent = '';
      root.appendChild(el('h2', { text: t.ticketNumber + ' · ' + t.status }));
      root.appendChild(el('p', { class: 'bvs-s', text: t.subject }));
      if (t.repliesByEmail) root.appendChild(el('p', { class: 'bvs-s', text: 'To keep your request private, our replies are shown only through the link we email to you.' }));
      t.messages.forEach(function (m) {
        root.appendChild(el('div', { class: 'bvs-m' + (m.from === 'you' ? ' you' : '') }, [
          el('div', { class: 'bvs-s', text: (m.from === 'you' ? 'You' : 'Support') + ' · ' + new Date(m.createdAt).toLocaleString() }),
          el('div', { text: m.body })]));
      });
      if (t.canReply) {
        var ta = el('textarea', { maxlength: '20000', 'aria-label': 'Your reply' });
        var send = el('button', { class: 'bvs-go', text: 'Send reply' });
        send.addEventListener('click', function () {
          if (!ta.value.trim()) return;
          send.disabled = true;
          call('POST', '/tickets/' + encodeURIComponent(number) + '/messages', { message: ta.value }, token)
            .then(function () { viewTicket(root, number, token); }).catch(function (x) { send.disabled = false; err(root, x.message); });
        });
        root.appendChild(ta); root.appendChild(send);
      }
      if (t.canRate) {
        var wrap = el('div', { class: 'bvs-r' }, [el('div', { class: 'bvs-s', text: 'How was our help?' })]);
        [1, 2, 3, 4, 5].forEach(function (n) {
          wrap.appendChild(el('button', { 'aria-label': n + ' out of 5', text: '★', onclick: function () {
            call('POST', '/tickets/' + encodeURIComponent(number) + '/feedback', { rating: n }, token)
              .then(function () { viewTicket(root, number, token); }).catch(function (x) { err(root, x.message); });
          } }));
        });
        root.appendChild(wrap);
      } else if (t.rated) root.appendChild(el('p', { class: 'bvs-s', text: 'Thanks for your feedback.' }));
      root.appendChild(el('p', {}, [el('button', { class: 'bvs-l', text: 'New request', onclick: function () { viewForm(root); } })]));
    }).catch(function (x) {
      root.textContent = '';
      // 404 = wrong, expired or revoked link (the server answers all three the same way). Forget
      // the stale link so it is not kept in this browser, and say what to do next.
      if (/not found/i.test(x.message)) {
        save(load().filter(function (e) { return e.n !== number; }));
        err(root, 'This link is no longer valid; it may have expired. Use the link in our most recent email, reply to that email, or start a new request.');
      } else err(root, x.message);
      root.appendChild(el('button', { class: 'bvs-l', text: 'New request', onclick: function () { viewForm(root); } })); });
  }

  // Deep link from a support email: https://site/#bv_ticket=BV-000123&bv_token=...
  // The token is in the fragment, so it was never sent to the site's server.
  function takeDeepLink() {
    var h = new URLSearchParams(String(location.hash || '').replace(/^#/, ''));
    var n = h.get('bv_ticket'), t = h.get('bv_token');
    if (!n || !t) return null;
    // Remove it from the address bar and history at once, keeping the page's own query string.
    if (history.replaceState) history.replaceState(history.state, '', location.pathname + location.search);
    return { n: n, t: t };
  }
  var pending = takeDeepLink(); // taken as soon as this script runs, before the config request returns

  function openDeepLink() {
    var d = pending || takeDeepLink();
    pending = null;
    if (!d) return;
    var l = load().filter(function (x) { return x.n !== d.n; }); l.unshift({ n: d.n, t: d.t }); save(l);
    open(function (root) { viewTicket(root, d.n, d.t); });
  }

  function mount() {
    document.head.appendChild(el('style', { text: css }));
    btn = el('button', { class: 'bvs-b', type: 'button', text: 'Support', 'aria-haspopup': 'dialog', onclick: function () {
      if (panel) return close();
      open(viewForm);
    } });
    document.body.appendChild(btn);
    openDeepLink();
    window.addEventListener('hashchange', openDeepLink);
  }

  call('GET', '/config').then(function (c) {
    if (!c || !c.enabled) return;
    cfg = c;
    if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
  }).catch(function () { /* unregistered site or desk off: render nothing */ });
})();
