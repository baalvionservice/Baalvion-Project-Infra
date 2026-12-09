// The floating panel. It lives in a shadow root so YouTube's styles cannot change it and it cannot change YouTube's.
// Everything shown from the service is set with textContent, never as markup.
(function () {
  const S = window.BaalvionShared;
  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
    .fab { position: fixed; right: 18px; bottom: 18px; z-index: 2147483000; display: flex; align-items: center; gap: 8px; padding: 10px 14px; border: 0; border-radius: 999px; background: #5b3df5; color: #fff; font-weight: 650; font-size: 13.5px; cursor: pointer; box-shadow: 0 8px 24px rgb(40 30 120 / 35%); }
    .fab:hover { background: #4a2fe0; }
    .panel { position: fixed; right: 18px; bottom: 18px; z-index: 2147483001; width: 380px; max-width: calc(100vw - 24px); max-height: calc(100vh - 36px); overflow: auto; background: #fff; color: #0a0a14; border: 1px solid #e3e3ee; border-radius: 16px; box-shadow: 0 24px 70px rgb(30 20 110 / 28%); font-size: 13.5px; line-height: 1.45; }
    .head { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-bottom: 1px solid #ececf4; position: sticky; top: 0; background: #fff; }
    .head b { flex: 1; font-size: 14px; }
    .x { border: 0; background: transparent; font-size: 20px; line-height: 1; cursor: pointer; color: #62627a; padding: 2px 6px; border-radius: 8px; }
    .x:hover { background: #f1f1f8; }
    .body { padding: 14px; display: grid; gap: 12px; }
    .row { display: flex; gap: 8px; }
    input, select { width: 100%; padding: 9px 10px; border: 1px solid #d5d5e2; border-radius: 10px; font-size: 14px; color: #0a0a14; background: #fff; }
    input:focus, select:focus { outline: 2px solid #5b3df5; outline-offset: 1px; }
    .btn { border: 1px solid #d5d5e2; background: #fff; color: #0a0a14; padding: 8px 12px; border-radius: 10px; font-weight: 600; font-size: 13px; cursor: pointer; white-space: nowrap; }
    .btn:hover { border-color: #62627a; }
    .btn.primary { background: #5b3df5; border-color: #5b3df5; color: #fff; }
    .btn.primary:hover { background: #4a2fe0; }
    .btn:disabled { opacity: .55; cursor: default; }
    .score { display: flex; align-items: center; gap: 14px; }
    .ring { position: relative; width: 74px; height: 74px; flex: none; }
    .ring svg { transform: rotate(-90deg); }
    .ring b { position: absolute; inset: 0; display: grid; place-items: center; font-size: 22px; }
    .pill { display: inline-block; padding: 2px 10px; border-radius: 99px; font-weight: 650; font-size: 12px; background: #f1f1f8; }
    .tiles { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
    .tile { background: #f6f6fb; border: 1px solid #ececf4; border-radius: 10px; padding: 8px 10px; }
    .tile small { display: block; color: #62627a; font-size: 11px; text-transform: uppercase; letter-spacing: .05em; font-weight: 600; }
    .tile b { font-size: 17px; }
    h4 { margin: 0 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: #62627a; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip { background: #f1efff; color: #3d24c7; border-radius: 99px; padding: 4px 10px; font-weight: 600; font-size: 12.5px; }
    .muted { color: #62627a; font-size: 12px; }
    .err { background: #fdf0d5; color: #8f5200; padding: 10px 12px; border-radius: 10px; }
    .link { color: #3d24c7; font-weight: 650; text-decoration: none; }
    .link:hover { text-decoration: underline; }
    .acct { background: #f6f6fb; border: 1px solid #ececf4; border-radius: 10px; padding: 8px 10px; display: grid; gap: 6px; }
    .acct .row { align-items: center; }
    .acct b { flex: 1; font-size: 12.5px; }
    .ok { color: #0b7a54; font-weight: 600; font-size: 12.5px; }
    .btn.small { padding: 4px 9px; font-size: 12px; }
    .skeleton { height: 74px; border-radius: 12px; background: linear-gradient(90deg, #f1f1f8 25%, #e6e6f2 37%, #f1f1f8 63%); background-size: 400% 100%; animation: sh 1.4s ease infinite; }
    @keyframes sh { 0% { background-position: 100% 50%; } 100% { background-position: 0 50%; } }
    @media (prefers-color-scheme: dark) { .acct { background: #1c1c2a; border-color: #2a2a3d; } .ok { color: #5fd3a6; } .panel, .head { background: #15151f; color: #f4f4fb; border-color: #2a2a3d; } input, select, .btn { background: #1c1c2a; color: #f4f4fb; border-color: #33334f; } .tile { background: #1c1c2a; border-color: #2a2a3d; } .tile small, h4, .muted { color: #9a9ab2; } .chip { background: #231f46; color: #b6a9ff; } .pill { background: #23233a; } .x:hover { background: #23233a; } .link { color: #b6a9ff; } }
  `;

  const el = (tag, props, ...kids) => {
    const node = Object.assign(document.createElement(tag), props || {});
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) node.append(kid);
    return node;
  };

  function ring(score, color) {
    const r = 32; const c = 2 * Math.PI * r;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '74'); svg.setAttribute('height', '74'); svg.setAttribute('viewBox', '0 0 74 74'); svg.setAttribute('aria-hidden', 'true');
    for (const [stroke, dash] of [['#e6e6f2', `${c} ${c}`], [color, `${(score / 100) * c} ${c}`]]) {
      const circle = document.createElementNS(ns, 'circle');
      for (const [k, v] of Object.entries({ cx: 37, cy: 37, r, fill: 'none', stroke, 'stroke-width': 8, 'stroke-linecap': 'round', 'stroke-dasharray': dash })) circle.setAttribute(k, String(v));
      svg.append(circle);
    }
    return el('div', { className: 'ring', role: 'img', ariaLabel: `Opportunity score ${score} out of 100` }, svg, el('b', { textContent: String(score) }));
  }

  /**
   * Creates the panel. `prefill()` supplies a keyword when the panel opens (from what the person is typing or watching).
   * Nothing is sent to the service until the person presses Check.
   */
  function createPanel({ prefill, context }) {
    const host = el('div', { id: 'baalvion-research-root' });
    const root = host.attachShadow({ mode: 'open' });
    root.append(el('style', { textContent: CSS }));
    const state = { open: false, region: 'US', q: '', status: 'idle', data: null, message: '', acct: { status: 'idle', me: null, ideas: null, notice: '', entering: false, busy: false, error: '' }, saved: { status: 'idle', message: '' } };

    const stored = chrome.storage && chrome.storage.sync ? chrome.storage.sync.get('region') : Promise.resolve({});
    Promise.resolve(stored).then((v) => { if (v && S.COUNTRIES.some((c) => c[0] === v.region)) { state.region = v.region; render(); } }).catch(() => {});

    async function check() {
      const q = S.normalise(state.q);
      if (q.length < 2) { state.status = 'error'; state.message = 'Type a keyword of at least two letters.'; render(); return; }
      state.status = 'loading'; state.saved = { status: 'idle', message: '' }; render();
      const answer = await chrome.runtime.sendMessage({ type: 'explore', q, region: state.region, language: S.languageFor(state.region) });
      if (!answer || !answer.ok) { state.status = 'error'; state.message = (answer && answer.message) || 'Something went wrong.'; }
      else { state.status = 'done'; state.data = answer.data; }
      render();
    }

    /** Asks the background for the connected account. With no connection nothing is sent anywhere. */
    async function loadAccount() {
      state.acct.status = 'loading'; render();
      const answer = await chrome.runtime.sendMessage({ type: 'account' }).catch(() => null);
      if (answer && answer.ok && answer.data) { state.acct.me = answer.data.me; state.acct.ideas = answer.data.suggestions; state.acct.notice = ''; }
      else { state.acct.me = null; state.acct.ideas = null; state.acct.notice = (answer && (answer.notice || (!answer.ok && answer.message))) || ''; }
      state.acct.status = 'ready'; render();
    }
    async function connect(code) {
      state.acct.busy = true; state.acct.error = ''; render();
      const answer = await chrome.runtime.sendMessage({ type: 'connect', code }).catch(() => null);
      state.acct.busy = false;
      if (answer && answer.ok && answer.data) { state.acct.me = answer.data.me; state.acct.ideas = answer.data.suggestions; state.acct.entering = false; state.acct.notice = ''; }
      else state.acct.error = (answer && answer.message) || 'Could not connect. Please try again.';
      render();
    }
    async function disconnect() {
      await chrome.runtime.sendMessage({ type: 'disconnect' }).catch(() => null);
      state.acct = { status: 'ready', me: null, ideas: null, notice: 'Disconnected. This browser can no longer reach your account.', entering: false, busy: false, error: '' };
      state.saved = { status: 'idle', message: '' }; render();
    }
    async function saveToAccount(d) {
      state.saved = { status: 'busy', message: '' }; render();
      const answer = await chrome.runtime.sendMessage({ type: 'save', q: d.q, region: d.region, language: d.language }).catch(() => null);
      if (answer && answer.ok) {
        state.saved = { status: 'done', message: 'Saved to your account.' };
        loadAccount();
      } else if (answer && answer.signedOut) { state.saved = { status: 'error', message: 'This browser is disconnected. Connect it again.' }; state.acct.me = null; render(); }
      else state.saved = { status: answer && answer.limit ? 'limit' : 'error', message: (answer && answer.message) || 'Could not save.' };
      render();
    }

    /** Connect box, or the connected account with its plan and what is left. Everything is set as text. */
    function accountBlock() {
      const a = state.acct;
      if (a.status === 'loading' && !a.me) return el('div', { className: 'muted', textContent: 'Checking your account…' });
      if (a.me) {
        const near = S.nearLimit(a.me);
        const out = el('div', { className: 'acct' },
          el('div', { className: 'row' }, el('b', { textContent: S.accountLine(a.me) }), (() => { const b = el('button', { className: 'btn small', type: 'button', textContent: 'Disconnect' }); b.addEventListener('click', disconnect); return b; })()),
          a.me.verified ? null : el('div', { className: 'muted', textContent: 'Verify your email on the site to save keywords.' }),
          near ? el('a', { className: 'link', href: a.me.upgrade_url, target: '_blank', rel: 'noopener noreferrer', textContent: a.me.plan === 'free' ? 'Almost full: see paid plans ↗' : 'Almost full: change plan ↗' }) : null);
        return out;
      }
      if (a.entering) {
        const input = el('input', { type: 'text', placeholder: 'ABCD-2345', maxLength: 12, ariaLabel: 'Connection code', autocomplete: 'off' });
        const go = el('button', { className: 'btn primary', type: 'button', textContent: a.busy ? 'Connecting…' : 'Connect', disabled: a.busy });
        const submit = () => connect(S.cleanCode(input.value) || input.value);
        go.addEventListener('click', submit);
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
        return el('div', { className: 'acct' },
          el('div', { className: 'row' }, input, go),
          a.error ? el('div', { className: 'err', role: 'alert', textContent: a.error }) : null,
          el('a', { className: 'link', href: `${BAALVION_CONFIG.siteBase}/extension`, target: '_blank', rel: 'noopener noreferrer', textContent: 'Get a code from your account ↗' }));
      }
      const open = el('button', { className: 'btn small', type: 'button', textContent: 'Connect account' });
      open.addEventListener('click', () => { state.acct.entering = true; render(); });
      return el('div', { className: 'acct' }, el('div', { className: 'row' }, el('b', { textContent: 'Save keywords to your account' }), open), a.notice ? el('div', { className: 'muted', textContent: a.notice }) : null);
    }

    /** Ideas from the person's own saved keywords. Choosing one only fills the box; nothing is sent until Check. */
    function ideasBlock() {
      const ideas = state.acct.ideas;
      if (!ideas || !ideas.best_openings || !ideas.best_openings.length) return null;
      return el('div', {}, el('h4', { textContent: 'Your best openings (from your saved keywords)' }),
        el('div', { className: 'chips' }, ...ideas.best_openings.map((i) => {
          const chip = el('button', { className: 'chip', type: 'button', textContent: `${i.q} · ${i.score}${i.change > 0 ? ' ↑' : ''}`, style: 'border:0;cursor:pointer' });
          chip.addEventListener('click', () => { state.q = i.q; state.region = i.region; render(); });
          return chip;
        })),
        ideas.needing_a_fresh_check > 0 ? el('div', { className: 'muted', textContent: `${ideas.needing_a_fresh_check} saved ${ideas.needing_a_fresh_check === 1 ? 'keyword has' : 'keywords have'} not been checked this week.` }) : null,
        el('div', { className: 'muted', textContent: ideas.note }));
    }

    function saveBlock(d) {
      const a = state.acct;
      if (!a.me) return el('a', { className: 'link', href: S.saveLink(BAALVION_CONFIG.siteBase, d.q, d.region, d.language), target: '_blank', rel: 'noopener noreferrer', textContent: 'Save this keyword to my account ↗' });
      const btn = el('button', { className: 'btn', type: 'button', textContent: state.saved.status === 'busy' ? 'Saving…' : 'Save to my account', disabled: state.saved.status === 'busy' || state.saved.status === 'done' });
      btn.addEventListener('click', () => saveToAccount(d));
      return el('div', {}, btn,
        state.saved.status === 'done' ? el('div', { className: 'ok', textContent: state.saved.message }) : null,
        state.saved.status === 'error' ? el('div', { className: 'err', role: 'alert', textContent: state.saved.message }) : null,
        state.saved.status === 'limit' ? el('div', { className: 'err', role: 'alert' }, state.saved.message, ' ', el('a', { className: 'link', href: a.me.upgrade_url, target: '_blank', rel: 'noopener noreferrer', textContent: 'See plans ↗' })) : null);
    }

    function copyButton(label, text) {
      const button = el('button', { className: 'btn', type: 'button', textContent: label });
      button.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; setTimeout(() => { button.textContent = label; }, 1800); } catch { button.textContent = 'Copy blocked'; }
      });
      return button;
    }

    function result(d) {
      const [label, color] = S.OPENING[d.opening] || ['', '#62627a'];
      const hashtags = S.hashtagLine(d.tags);
      const link = `${BAALVION_CONFIG.siteBase}/explore?${new URLSearchParams({ q: d.q, country: d.region, lang: d.language })}`;
      return [
        el('div', { className: 'score' }, ring(d.score, color), el('div', {}, el('div', { className: 'pill', textContent: label, style: `color:${color}` }), el('div', { className: 'muted', textContent: d.cached ? 'Saved result' : 'Checked just now', style: 'margin-top:4px' }))),
        el('div', { className: 'tiles' },
          ...[['Small-channel wins', String(d.small_wins)], ['Typical views', S.short(d.median_views)], ['Typical length', d.typical_minutes ? `${d.typical_minutes} min` : '—'], ['Shorts in results', `${d.shorts_share}%`]]
            .map(([k, v]) => el('div', { className: 'tile' }, el('small', { textContent: k }), el('b', { textContent: v })))),
        d.tags.length ? el('div', {}, el('h4', { textContent: 'Tags winners share' }), el('div', { className: 'chips' }, ...d.tags.slice(0, 10).map((t) => el('span', { className: 'chip', textContent: t.tag })))) : el('div', { className: 'muted', textContent: 'No tag repeats across these videos.' }),
        d.tags.length ? el('div', { className: 'row' }, copyButton('Copy tags', d.tags.slice(0, 10).map((t) => t.tag).join(', ')), copyButton('Copy hashtags', hashtags)) : null,
        d.times && d.times.enough
          ? el('div', {}, el('h4', { textContent: 'When winners posted' }), el('div', { textContent: `${d.times.days.map((x) => x.day).join(' · ')} — ${d.times.hours.map((h) => `${String(h.hour).padStart(2, '0')}:00`).join(' · ')}` }), el('div', { className: 'muted', textContent: d.times.note }))
          : el('div', { className: 'muted', textContent: (d.times && d.times.note) || '' }),
        el('div', { className: 'muted', textContent: d.note }),
        saveBlock(d),
        el('a', { className: 'link', href: link, target: '_blank', rel: 'noopener noreferrer', textContent: 'Open the full report ↗' }),
      ];
    }

    /** In Studio: checks on the title currently typed. Read and judged on this computer; nothing is sent. */
    function titleBlock() {
      const title = S.studioTitle(document);
      const checks = S.titleChecks(title, state.q);
      if (!checks.length) return null;
      return el('div', {}, el('h4', { textContent: 'Title check (on your computer)' }),
        ...checks.map((c) => el('div', { style: 'margin:4px 0' }, el('b', { textContent: `${c.ok ? '✓' : '!'} ${c.label}`, style: `color:${c.ok ? '#0b7a54' : '#8f5200'}` }), el('div', { className: 'muted', textContent: c.detail }))),
        el('div', { className: 'muted', textContent: 'Good habits, not ranking rules. Nobody outside YouTube knows exactly how it ranks.' }));
    }

    function render() {
      root.querySelectorAll('.fab, .panel').forEach((n) => n.remove());
      if (!state.open) {
        const fab = el('button', { className: 'fab', type: 'button', textContent: 'Baalvion Research', ariaLabel: 'Open Baalvion Research' });
        fab.addEventListener('click', () => api.open());
        root.append(fab);
        return;
      }
      const input = el('input', { type: 'text', value: state.q, placeholder: context === 'studio' ? 'Keyword for this video' : 'Keyword to check', maxLength: 80, ariaLabel: 'Keyword' });
      input.addEventListener('input', () => { state.q = input.value; });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') check(); });
      const select = el('select', { ariaLabel: 'Country' }, ...S.COUNTRIES.map(([code, name]) => el('option', { value: code, textContent: name, selected: code === state.region })));
      select.addEventListener('change', () => { state.region = select.value; try { chrome.storage.sync.set({ region: state.region }); } catch { /* settings unavailable */ } });
      const go = el('button', { className: 'btn primary', type: 'button', textContent: state.status === 'loading' ? 'Checking…' : 'Check', disabled: state.status === 'loading' });
      go.addEventListener('click', check);
      const close = el('button', { className: 'x', type: 'button', textContent: '×', ariaLabel: 'Close' });
      close.addEventListener('click', () => api.close());

      const body = [
        accountBlock(),
        el('div', { className: 'row' }, input, go),
        select,
        state.status === 'idle' ? ideasBlock() : null,
        state.status === 'loading' ? el('div', { className: 'skeleton' }) : null,
        state.status === 'error' ? el('div', { className: 'err', role: 'alert', textContent: state.message }) : null,
        state.status === 'done' && state.data ? result(state.data) : null,
        context === 'studio' ? titleBlock() : null,
        state.status === 'idle' ? el('div', { className: 'muted', textContent: context === 'studio' ? 'The title you type is read on your computer only to suggest a keyword. Only the keyword you press Check on is sent.' : 'Only the keyword you press Check on is sent to Baalvion Research.' }) : null,
      ];
      root.append(el('div', { className: 'panel', role: 'dialog', ariaLabel: 'Baalvion Research' }, el('div', { className: 'head' }, el('b', { textContent: 'Baalvion Research' }), close), el('div', { className: 'body' }, ...body)));
      if (state.status !== 'loading') input.focus({ preventScroll: true });
    }

    const api = {
      host,
      open(q) {
        if (typeof q === 'string' && q) state.q = q; else if (!state.q) state.q = (prefill && prefill()) || '';
        state.open = true; render();
        if (state.acct.status === 'idle') loadAccount();
      },
      close() { state.open = false; render(); },
      toggle() { state.open ? api.close() : api.open(); },
      setSuggestion(q) { if (!state.open) state.q = q; },
      /** Opens with a keyword and checks it straight away. */
      check(q) { state.q = q; state.open = true; check(); if (state.acct.status === 'idle') loadAccount(); },
    };
    render();
    return api;
  }

  window.BaalvionPanel = { createPanel };
})();
