// The floating panel. It lives in a shadow root so YouTube's styles cannot change it and it cannot change YouTube's.
// Everything shown from the service is set with textContent, never as markup.
(function () {
  const S = window.BaalvionShared;
  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
    .fab { position: fixed; right: 18px; bottom: 18px; z-index: 2147483000; display: flex; align-items: center; gap: 8px; padding: 10px 14px; border: 0; border-radius: 999px; background: #17409a; color: #fff; font-weight: 650; font-size: 13.5px; cursor: pointer; box-shadow: 0 8px 24px rgb(40 30 120 / 35%); }
    .fab:hover { background: #10327a; }
    .panel { position: fixed; right: 18px; bottom: 18px; z-index: 2147483001; width: 380px; max-width: calc(100vw - 24px); max-height: calc(100vh - 36px); overflow: auto; background: #fff; color: #0a0a14; border: 1px solid #e3e3ee; border-radius: 16px; box-shadow: 0 24px 70px rgb(30 20 110 / 28%); font-size: 13.5px; line-height: 1.45; }
    .head { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-bottom: 1px solid #ececf4; position: sticky; top: 0; background: #fff; }
    .head b { flex: 1; font-size: 14px; }
    .x { border: 0; background: transparent; font-size: 20px; line-height: 1; cursor: pointer; color: #62627a; padding: 2px 6px; border-radius: 8px; }
    .x:hover { background: #f1f1f8; }
    .body { padding: 14px; display: grid; gap: 12px; }
    .row { display: flex; gap: 8px; }
    input, select { width: 100%; padding: 9px 10px; border: 1px solid #d5d5e2; border-radius: 10px; font-size: 14px; color: #0a0a14; background: #fff; }
    input:focus, select:focus { outline: 2px solid #17409a; outline-offset: 1px; }
    .btn { border: 1px solid #d5d5e2; background: #fff; color: #0a0a14; padding: 8px 12px; border-radius: 10px; font-weight: 600; font-size: 13px; cursor: pointer; white-space: nowrap; }
    .btn:hover { border-color: #62627a; }
    .btn.primary { background: #17409a; border-color: #17409a; color: #fff; }
    .btn.primary:hover { background: #10327a; }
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
    .chip { background: #eaf0ff; color: #17409a; border-radius: 99px; padding: 4px 10px; font-weight: 600; font-size: 12.5px; }
    .muted { color: #62627a; font-size: 12px; }
    .err { background: #fdf0d5; color: #8f5200; padding: 10px 12px; border-radius: 10px; }
    .link { color: #17409a; font-weight: 650; text-decoration: none; }
    .link:hover { text-decoration: underline; }
    .acct { background: #f6f6fb; border: 1px solid #ececf4; border-radius: 10px; padding: 8px 10px; display: grid; gap: 6px; }
    .acct .row { align-items: center; }
    .acct b { flex: 1; font-size: 12.5px; }
    .ok { color: #0b7a54; font-weight: 600; font-size: 12.5px; }
    .btn.small { padding: 4px 9px; font-size: 12px; }
    .verdict { border: 1px solid #ececf4; border-radius: 12px; padding: 10px 12px; display: grid; gap: 6px; background: #fbfbfe; }
    .verdict b { font-size: 14px; } .verdict p { margin: 0; font-size: 13px; line-height: 1.45; }
    .win { display: grid; gap: 2px; padding: 8px 0; border-top: 1px solid #ececf4; }
    .win .chip { justify-self: start; margin-top: 4px; }
    .win a { color: #0a0a14; font-weight: 600; font-size: 13px; text-decoration: none; } .win a:hover { text-decoration: underline; }
    .lockcard { border: 1px dashed #a9c0f5; border-radius: 12px; padding: 10px 12px; display: grid; gap: 6px; background: #f3f6ff; }
    .lockcard p { margin: 0; font-size: 13px; line-height: 1.45; }
    .skeleton { height: 74px; border-radius: 12px; background: linear-gradient(90deg, #f1f1f8 25%, #e6e6f2 37%, #f1f1f8 63%); background-size: 400% 100%; animation: sh 1.4s ease infinite; }
    @keyframes sh { 0% { background-position: 100% 50%; } 100% { background-position: 0 50%; } }
    /* Dark follows the page’s own theme (YouTube sets a dark attribute on the page), not the computer setting. */
    :host(.dk) .acct { background: #1c1c2a; border-color: #2a2a3d; } :host(.dk) .ok { color: #5fd3a6; } :host(.dk) .panel, :host(.dk) .head { background: #15151f; color: #f4f4fb; border-color: #2a2a3d; } :host(.dk) input, :host(.dk) select, :host(.dk) .btn { background: #1c1c2a; color: #f4f4fb; border-color: #33334f; } :host(.dk) .tile { background: #1c1c2a; border-color: #2a2a3d; } :host(.dk) .tile small, :host(.dk) h4, :host(.dk) .muted { color: #9a9ab2; } :host(.dk) .chip { background: #17223f; color: #9dbaff; } :host(.dk) .pill { background: #23233a; } :host(.dk) .x:hover { background: #23233a; } :host(.dk) .link { color: #9dbaff; } :host(.dk) .verdict { background: #1c1c2a; border-color: #2a2a3d; } :host(.dk) .lockcard { background: #17223f; border-color: #2c3d6b; } :host(.dk) .win { border-top-color: #2a2a3d; } :host(.dk) .win a { color: #f4f4fb; } :host(.dk) .err { background: #3a2a0c; color: #ffd48a; } :host(.dk) .skeleton { background: linear-gradient(90deg, #1c1c2a 25%, #26263a 37%, #1c1c2a 63%); background-size: 400% 100%; } :host(.dk) .pill { color: #f4f4fb; } :host(.dk) .btn.primary { background: #3b6fe0; border-color: #3b6fe0; color: #fff; } :host(.dk) .btn.primary:hover { background: #4d7fee; }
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
    for (const [stroke, dash] of [['rgb(128 128 160 / 28%)', `${c} ${c}`], [color, `${(score / 100) * c} ${c}`]]) {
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
    const syncTheme = () => host.classList.toggle('dk', document.documentElement.hasAttribute('dark'));
    syncTheme();
    new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['dark'] });
    const state = { open: false, region: 'US', q: '', status: 'idle', data: null, message: '', acct: { status: 'idle', me: null, ideas: null, notice: '', entering: false, busy: false, error: '' }, ideas: { status: 'idle', key: '', result: null, message: '' }, patterns: {}, mode: 'check', niche: { status: 'idle', region: '', data: null, message: '' }, tracked: [], channel: { status: 'idle', data: null }, ai: { status: 'idle', usage: null, result: null, message: '' }, saved: { status: 'idle', message: '' } };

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
      if (state.acct.me) { loadChannel(); loadTracked(); loadAi(); }
    }
    async function loadTracked() {
      const answer = await chrome.runtime.sendMessage({ type: 'savedlist' }).catch(() => null);
      state.tracked = answer && answer.ok && answer.data ? answer.data.items : []; render();
    }
    /** Niches for the chosen country: what is blooming, what is open, and the small channels beating their size. */
    async function fetchNiche(region) {
      const answer = await chrome.runtime.sendMessage({ type: 'niche', region }).catch(() => null);
      if (state.niche.region !== region) return; // the person changed country meanwhile
      state.niche = answer && answer.ok ? { status: 'done', region, data: S.nicheSections(answer.data), message: '' } : { status: 'error', region, data: null, message: (answer && answer.message) || 'Something went wrong.' };
      render();
    }
    function goCheck(q) { state.mode = 'check'; state.q = q; check(); }
    /** The niche view. Each line is something a person can press to check it. */
    function nicheView() {
      const n = state.niche;
      const country = (S.COUNTRIES.find((c) => c[0] === state.region) || [])[1] || state.region;
      if (n.status === 'idle' || n.region !== state.region) { const region = state.region; state.niche = { status: 'loading', region, data: null, message: '' }; setTimeout(() => fetchNiche(region), 0); return [el('div', { className: 'skeleton' })]; }
      if (n.status === 'loading') return [el('div', { className: 'skeleton' })];
      if (n.status === 'error') return [el('div', { className: 'err', role: 'alert', textContent: n.message })];
      const d = n.data;
      const chip = (q, title) => { const c = el('button', { className: 'chip', type: 'button', textContent: q, title, style: 'border:0;cursor:pointer' }); c.addEventListener('click', () => goCheck(q)); return c; };
      const out = [el('div', { className: 'muted', textContent: `From searches made on Baalvion Research in the last 30 days in ${country}. A snapshot of those searches, not all of YouTube.` })];
      out.push(el('h4', { textContent: 'Blooming now' }));
      out.push(d.rising.length
        ? el('div', {}, ...d.rising.map((r) => el('div', { className: 'win' }, chip(r.q, 'Check this keyword'), el('div', { className: 'muted', textContent: `Score ${r.from} → ${r.to} over ${r.days} days · ${r.wins} small-channel ${r.wins === 1 ? 'win' : 'wins'}${r.wins_change > 0 ? ` (+${r.wins_change})` : ''}` }))))
        : el('div', { className: 'muted', textContent: 'No niche here has been checked twice, a week apart, with a clear rise yet. This fills in as keywords are checked again over the weeks.' }));
      out.push(el('h4', { textContent: 'Open niches' }));
      out.push(d.open.length
        ? el('div', { className: 'chips' }, ...d.open.map((o) => chip(o.q, `Score ${o.score}, ${o.small_wins} small-channel wins`)))
        : el('div', { className: 'muted', textContent: d.judged ? `${d.judged} keywords checked here so far; none is a clear opening yet.` : 'No keyword has been checked here yet.' }));
      out.push(el('h4', { textContent: 'Small channels beating their size' }));
      out.push(d.winners.length
        ? el('div', {}, ...d.winners.map((v) => el('div', { className: 'win' }, el('a', { href: `https://www.youtube.com/watch?v=${v.id}`, target: '_blank', rel: 'noopener noreferrer', textContent: v.title }), el('div', { className: 'muted', textContent: `${v.channel} · ${S.short(v.subs)} subscribers · ${S.short(v.views)} views · ${v.times}× its size` }), chip(v.keyword, 'Check this keyword'))))
        : el('div', { className: 'muted', textContent: 'None found in the saved searches for this country yet.' }));
      return out;
    }
    /** The person's own channel numbers, asked for once after connecting. */
    async function loadChannel() {
      if (state.channel.status !== 'idle') return;
      state.channel.status = 'loading';
      const answer = await chrome.runtime.sendMessage({ type: 'channel' }).catch(() => null);
      state.channel = { status: 'ready', data: answer && answer.ok ? answer.data : null }; render();
    }
    async function loadAi() {
      const answer = await chrome.runtime.sendMessage({ type: 'aiusage' }).catch(() => null);
      state.ai.usage = answer && answer.ok ? answer.data : null; render();
    }
    async function improveTitle(title) {
      state.ai.status = 'loading'; state.ai.message = ''; render();
      const answer = await chrome.runtime.sendMessage({ type: 'titlecheck', title, q: S.normalise(state.q), region: state.region, language: S.languageFor(state.region) }).catch(() => null);
      if (answer && answer.ok) { state.ai.status = 'done'; state.ai.result = answer.data; loadAi(); }
      else { state.ai.status = answer && answer.locked ? 'locked' : 'error'; state.ai.message = (answer && answer.message) || 'Something went wrong. Please try again.'; }
      render();
    }
    async function connect(code) {
      state.acct.busy = true; state.acct.error = ''; render();
      const answer = await chrome.runtime.sendMessage({ type: 'connect', code }).catch(() => null);
      state.acct.busy = false;
      if (answer && answer.ok && answer.data) { state.acct.me = answer.data.me; state.acct.ideas = answer.data.suggestions; state.acct.entering = false; state.acct.notice = ''; loadChannel(); loadTracked(); loadAi(); }
      else state.acct.error = (answer && answer.message) || 'Could not connect. Please try again.';
      render();
    }
    async function disconnect() {
      await chrome.runtime.sendMessage({ type: 'disconnect' }).catch(() => null);
      state.tracked = []; state.channel = { status: 'idle', data: null }; state.ai = { status: 'idle', usage: null, result: null, message: '' };
      state.acct = { status: 'ready', me: null, ideas: null, notice: 'Disconnected. This browser can no longer reach your account.', entering: false, busy: false, error: '' };
      state.saved = { status: 'idle', message: '' }; render();
    }
    async function saveToAccount(d) {
      state.saved = { status: 'busy', message: '' }; render();
      const answer = await chrome.runtime.sendMessage({ type: 'save', q: d.q, region: d.region, language: d.language }).catch(() => null);
      if (answer && answer.ok) {
        state.saved = { status: 'done', message: 'Tracking this keyword.' };
        loadTracked();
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
      const item = state.tracked.find((t) => S.sameKeyword(t, d));
      const line = item ? S.trackingLine(item, d) : null;
      const btn = el('button', { className: 'btn', type: 'button', textContent: state.saved.status === 'busy' ? 'Saving…' : item ? 'Update tracking' : 'Track this keyword', disabled: state.saved.status === 'busy' || state.saved.status === 'done' });
      btn.addEventListener('click', () => saveToAccount(d));
      return el('div', {}, line ? el('div', { className: 'ok', textContent: line, style: 'margin-bottom:6px' }) : null, btn,
        !item && state.saved.status === 'idle' ? el('div', { className: 'muted', textContent: 'Saves it to your account so you can see its score move when you check again.' }) : null,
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

    /** A few plain sentences, each from a number in this result. */
    function verdictBlock(d) {
      const v = S.plainVerdict(d);
      if (!v) return null;
      return el('div', { className: 'verdict' }, el('b', { textContent: v.headline }), ...v.lines.map((t) => el('p', { textContent: t })), el('p', { textContent: v.next, style: 'font-weight:600' }));
    }
    /** The videos that prove it: small channels with real views. Each opens on YouTube. */
    function winnersBlock(d) {
      const list = S.smallWinners(d).slice(0, 3);
      if (!list.length) return null;
      return el('div', {}, el('h4', { textContent: 'Small channels that won here' }),
        ...list.map((w) => el('div', { className: 'win' },
          el('a', { href: `https://www.youtube.com/watch?v=${w.id}`, target: '_blank', rel: 'noopener noreferrer', textContent: String(w.title).slice(0, 90) }),
          el('div', { className: 'muted', textContent: `${String(w.channel).slice(0, 40)} · ${S.short(w.subs)} subscribers · ${S.short(w.views)} views` }),
          el('div', { className: 'muted', textContent: S.postedLine(w, S.viewerZone(), Date.now()) }),
          patternBlock(w))));
    }
    /** How the winner's channel posts. Read from its latest public videos only when the person presses the button. */
    function patternBlock(w) {
      const id = String(w.channel_id || '');
      if (!/^UC[\w-]{22}$/.test(id)) return null;
      const st = state.patterns[id];
      if (!st) {
        const b = el('button', { className: 'btn small', type: 'button', textContent: "See this channel's pattern", style: 'justify-self:start;margin-top:4px' });
        b.addEventListener('click', async () => {
          state.patterns[id] = { status: 'loading' }; render();
          const answer = await chrome.runtime.sendMessage({ type: 'pattern', channel: id }).catch(() => null);
          state.patterns[id] = answer && answer.ok ? { status: 'done', data: answer.data } : { status: 'error', message: (answer && answer.message) || 'Something went wrong.' };
          render();
        });
        return b;
      }
      if (st.status === 'loading') return el('div', { className: 'muted', textContent: 'Reading this channel…' });
      if (st.status === 'error') return el('div', { className: 'err', role: 'alert', textContent: st.message });
      const lines = S.patternLines(st.data, st.data.country || w.country, S.viewerZone(), Date.now());
      return el('div', { className: 'verdict', style: 'margin-top:6px' }, ...lines.map((t) => el('p', { textContent: t })), el('div', { className: 'muted', textContent: st.data.note || '' }));
    }
    /** When winners posted, in the country's time and the reader's own. */
    function timeBlock(d) {
      const advice = S.bestTimeAdvice(d, state.region, S.viewerZone(), Date.now());
      if (!advice) return el('div', { className: 'muted', textContent: (d.times && d.times.note) || '' });
      return el('div', { className: 'verdict' }, el('b', { textContent: 'When to post' }), ...advice.lines.map((t) => el('p', { textContent: t })), el('p', { className: 'muted', textContent: advice.nudge }));
    }
    async function getIdeas(d) {
      const key = `${d.q}|${d.region}`;
      state.ideas = { status: 'loading', key, result: null, message: '' }; render();
      const answer = await chrome.runtime.sendMessage({ type: 'ideas', q: d.q, region: d.region, language: d.language }).catch(() => null);
      state.ideas = answer && answer.ok ? { status: 'done', key, result: answer.data, message: '' } : { status: answer && answer.locked ? 'locked' : 'error', key, result: null, message: (answer && answer.message) || 'Something went wrong.' };
      if (answer && answer.ok) loadAi();
      render();
    }
    /** Is there a window, where are the gaps, and (Pro) what to make. Every line comes from this keyword's own result. */
    function makeNextBlock(d) {
      const tz = S.viewerZone();
      const win = S.windowView(d, tz, Date.now());
      const gaps = S.gapPhrases(d);
      const parts = [];
      if (win) {
        parts.push(el('div', { className: 'verdict' }, el('b', { textContent: win.headline, style: win.state === 'open' ? 'color:#0b7a54' : win.state === 'crowded' ? 'color:#8f5200' : '' }),
          ...win.lines.map((t) => el('p', { textContent: t })),
          ...win.videos.map((v) => el('div', { className: 'win' }, el('a', { href: `https://www.youtube.com/watch?v=${v.id}`, target: '_blank', rel: 'noopener noreferrer', textContent: v.title }), el('div', { className: 'muted', textContent: v.line }))),
          el('div', { className: 'muted', textContent: (d.window && d.window.note) || '' })));
      }
      if (gaps.length) {
        parts.push(el('div', {}, el('h4', { textContent: 'Gaps: small channels win, few videos' }),
          el('div', { className: 'chips' }, ...gaps.map((g) => { const c = el('button', { className: 'chip', type: 'button', textContent: g.phrase, title: `${g.videos} videos use it, ${g.small_wins} are small-channel wins, middle views ${S.short(g.median_views)}`, style: 'border:0;cursor:pointer' }); c.addEventListener('click', () => { state.q = g.phrase; check(); }); return c; })),
          el('div', { className: 'muted', textContent: 'Phrases from these results where small channels already win. Not search volume.' })));
      }
      parts.push(ideasBlock2(d));
      return el('div', { style: 'display:grid;gap:10px' }, ...parts.filter(Boolean));
    }
    function ideasBlock2(d) {
      const upgrade = `${BAALVION_CONFIG.siteBase}/plan`;
      const lock = (text) => el('div', { className: 'lockcard' }, el('p', {}, el('span', { textContent: '🔒 ' }), el('b', { textContent: 'AI video ideas for this are part of the Pro plans. ' }), text), el('a', { className: 'link', href: upgrade, target: '_blank', rel: 'noopener noreferrer', textContent: 'See the Pro plans ↗' }));
      const u = state.ai.usage;
      const mine = state.ideas.key === `${d.q}|${d.region}`;
      if (!state.acct.me) return lock('Connect your account to see whether your plan includes it.');
      if ((mine && state.ideas.status === 'locked') || (u && u.locked)) return lock('Your plan does not include AI yet.');
      if (u && !u.enabled) return el('div', { className: 'muted', textContent: 'AI video ideas are not switched on yet.' });
      if (!u) return null;
      const go = el('button', { className: 'btn primary', type: 'button', textContent: mine && state.ideas.status === 'loading' ? 'Working…' : 'What should I make? (AI)', disabled: mine && state.ideas.status === 'loading' });
      go.addEventListener('click', () => getIdeas(d));
      const out = [go, el('div', { className: 'muted', textContent: `Pressing this sends the keyword and country to Baalvion. ${typeof u.remaining === 'number' ? `${u.remaining} AI credits left this month.` : ''}` })];
      if (mine && state.ideas.status === 'error') out.push(el('div', { className: 'err', role: 'alert', textContent: state.ideas.message }));
      if (mine && state.ideas.status === 'done' && state.ideas.result) {
        for (const i of (state.ideas.result.ideas || []).slice(0, 3)) out.push(el('div', { className: 'win' }, el('b', { textContent: String(i.title).slice(0, 100), style: 'font-size:13px' }), el('div', { textContent: String(i.concept).slice(0, 300), style: 'font-size:13px' }), el('div', { className: 'muted', textContent: `${String(i.format).slice(0, 60)} · for ${String(i.audience).slice(0, 80)}` }), copyButton('Copy title', String(i.title).slice(0, 100))));
        out.push(el('div', { className: 'muted', textContent: state.ideas.result.based_on || '' }));
      }
      return el('div', {}, el('h4', { textContent: 'What to make' }), ...out);
    }
    /** Phrases from the result to check next. Pressing one fills the box and checks it. */
    function relatedBlock(d) {
      const list = S.relatedPhrases(d);
      if (!list.length) return null;
      return el('div', {}, el('h4', { textContent: 'Check next' }),
        el('div', { className: 'chips' }, ...list.map((r) => {
          const chip = el('button', { className: 'chip', type: 'button', textContent: r.phrase, title: `${r.videos} ${r.videos === 1 ? 'video' : 'videos'} use this phrase`, style: 'border:0;cursor:pointer' });
          chip.addEventListener('click', () => { state.q = r.phrase; check(); });
          return chip;
        })));
    }
    /** Your channel beside these winners. Free for any connected account with a channel; otherwise it says what to do. */
    function compareBlock(d) {
      const a = state.acct;
      if (!a.me) {
        const open = el('button', { className: 'btn small', type: 'button', textContent: 'Connect account' });
        open.addEventListener('click', () => { state.acct.entering = true; render(); });
        return el('div', { className: 'lockcard' }, el('p', {}, el('b', { textContent: 'How does your channel compare? ' }), 'Connect your account to set your own usual views and size beside these winners.'), open);
      }
      if (state.channel.status !== 'ready') return el('div', { className: 'muted', textContent: 'Reading your channel…' });
      const ch = state.channel.data;
      if (!ch || !ch.connected) return el('div', { className: 'lockcard' }, el('p', {}, el('b', { textContent: 'How does your channel compare? ' }), 'Connect your YouTube channel on the site and it will show here.'), el('a', { className: 'link', href: `${BAALVION_CONFIG.siteBase}/channels`, target: '_blank', rel: 'noopener noreferrer', textContent: 'Connect your channel ↗' }));
      const cmp = S.compareWithChannel(d, ch);
      if (!cmp) return el('div', { className: 'muted', textContent: 'Too few small-channel winners here to compare your channel fairly.' });
      return el('div', { className: 'verdict' }, el('b', { textContent: `Your channel: ${String(cmp.title).slice(0, 40)}` }), ...cmp.lines.map((t) => el('p', { textContent: t })));
    }

    function result(d) {
      const [label, color] = S.OPENING[d.opening] || ['', '#62627a'];
      const hashtags = S.hashtagLine(d.tags);
      const link = `${BAALVION_CONFIG.siteBase}/explore?${new URLSearchParams({ q: d.q, country: d.region, lang: d.language })}`;
      return [
        el('div', { className: 'score' }, ring(d.score, color), el('div', {}, el('div', { className: 'pill', textContent: (S.plainVerdict(d) || {}).headline || label, style: `color:${{ enter: '#0b7a54', wait: '#8f5200', avoid: '#b02a22' }[(S.plainVerdict(d) || {}).verdict] || '#62627a'}` }), el('div', { className: 'muted', textContent: d.cached ? 'Saved result' : 'Checked just now', style: 'margin-top:4px' }))),
        verdictBlock(d),
        makeNextBlock(d),
        el('div', { className: 'tiles' },
          ...[['Small-channel wins', String(d.small_wins)], ["Winners' middle views", S.short(S.winnerViews(d))], ['Typical length', d.typical_minutes ? `${d.typical_minutes} min` : '—'], ['Shorts in results', `${d.shorts_share}%`]]
            .map(([k, v]) => el('div', { className: 'tile' }, el('small', { textContent: k }), el('b', { textContent: v })))),
        winnersBlock(d),
        compareBlock(d),
        relatedBlock(d),
        d.tags.length ? el('div', {}, el('h4', { textContent: 'Tags winners share' }), el('div', { className: 'chips' }, ...d.tags.slice(0, 10).map((t) => el('span', { className: 'chip', textContent: t.tag })))) : el('div', { className: 'muted', textContent: 'No tag repeats across these videos.' }),
        d.tags.length ? el('div', { className: 'row' }, copyButton('Copy tags', d.tags.slice(0, 10).map((t) => t.tag).join(', ')), copyButton('Copy hashtags', hashtags)) : null,
        timeBlock(d),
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

    /** In Studio: AI rewrites of the typed title. A Pro feature, shown as such on plans without it. Sends the title only when pressed. */
    function aiTitleBlock() {
      const title = S.studioTitle(document);
      if (title.length < 5) return null;
      const upgrade = `${BAALVION_CONFIG.siteBase}/plan`;
      const lock = (text) => el('div', { className: 'lockcard' }, el('p', {}, el('span', { textContent: '🔒 ' }), el('b', { textContent: 'AI title rewrites are part of the Pro plans. ' }), text), el('a', { className: 'link', href: upgrade, target: '_blank', rel: 'noopener noreferrer', textContent: 'See the Pro plans ↗' }));
      const u = state.ai.usage;
      if (!state.acct.me) return lock('Connect your account to see whether your plan includes it.');
      if (state.ai.status === 'locked' || (u && u.locked)) return lock('Your plan does not include AI yet.');
      if (u && !u.enabled) return el('div', { className: 'muted', textContent: 'AI title rewrites are not switched on yet.' });
      if (!u) return null;
      const out = [];
      const go = el('button', { className: 'btn primary', type: 'button', textContent: state.ai.status === 'loading' ? 'Working…' : 'Improve this title with AI', disabled: state.ai.status === 'loading' });
      go.addEventListener('click', () => improveTitle(title));
      out.push(el('h4', { textContent: 'AI title help' }), go, el('div', { className: 'muted', textContent: `Pressing this sends your title and keyword to Baalvion. ${typeof u.remaining === 'number' ? `${u.remaining} AI credits left this month.` : ''}` }));
      if (state.ai.status === 'error') out.push(el('div', { className: 'err', role: 'alert', textContent: state.ai.message }));
      if (state.ai.status === 'done' && state.ai.result) {
        out.push(el('p', { textContent: String(state.ai.result.summary || '').slice(0, 400), style: 'margin:6px 0;font-size:13px' }));
        for (const t of (state.ai.result.rewrites || []).slice(0, 3)) out.push(el('div', { className: 'row', style: 'align-items:center' }, el('span', { textContent: String(t).slice(0, 100), style: 'flex:1;font-size:13px' }), copyButton('Copy', String(t).slice(0, 100))));
      }
      return el('div', {}, ...out);
    }

    function modeTabs() {
      const tab = (mode, text) => { const b = el('button', { className: `btn small${state.mode === mode ? ' primary' : ''}`, type: 'button', textContent: text }); b.addEventListener('click', () => { state.mode = mode; render(); }); return b; };
      return el('div', { className: 'row' }, tab('check', 'Check a keyword'), tab('niche', 'Find a niche'));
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
        modeTabs(),
        state.mode === 'niche' ? null : el('div', { className: 'row' }, input, go),
        select,
        ...(state.mode === 'niche' ? nicheView() : []),
        state.mode === 'niche' ? null : state.status === 'idle' ? ideasBlock() : null,
        state.mode === 'niche' ? null : state.status === 'loading' ? el('div', { className: 'skeleton' }) : null,
        state.mode === 'niche' ? null : state.status === 'error' ? el('div', { className: 'err', role: 'alert', textContent: state.message }) : null,
        state.mode === 'niche' ? null : state.status === 'done' && state.data ? result(state.data) : null,
        context === 'studio' ? titleBlock() : null,
        context === 'studio' ? aiTitleBlock() : null,
        state.status === 'idle' ? el('div', { className: 'muted', textContent: context === 'studio' ? 'The title you type is read on your computer to suggest a keyword and check it. Only a keyword you press Check on, or a title you press AI help on, is sent.' : 'Only the keyword you press Check on is sent to Baalvion Research.' }) : null,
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
