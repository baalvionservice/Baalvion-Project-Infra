// Runs on YouTube and YouTube Studio. It shows a small button; the panel opens only when the person asks, and a keyword is sent
// to Baalvion Research only when they press Check. On a YouTube search page a chip offers to check the keyword searched for.
(function () {
  if (window.__baalvionResearchLoaded) return;
  window.__baalvionResearchLoaded = true;
  const S = window.BaalvionShared;
  const inStudio = location.hostname === 'studio.youtube.com';

  const panel = window.BaalvionPanel.createPanel({
    context: inStudio ? 'studio' : 'youtube',
    // What to suggest when the panel opens: the title being typed in Studio, the video being watched, or the search just made.
    prefill: () => {
      if (inStudio) return S.keywordFromTitle(S.studioTitle(document));
      return S.queryFromUrl(location.href) || S.keywordFromTitle(S.watchTitle(document));
    },
  });
  document.documentElement.append(panel.host);

  chrome.runtime.onMessage.addListener((message) => { if (message && message.type === 'toggle') panel.toggle(); });

  // YouTube changes pages without reloading, so the search chip follows the address.
  let chip = null;
  let lastQuery = '';
  function syncChip() {
    const q = inStudio ? '' : S.queryFromUrl(location.href);
    if (q === lastQuery) return;
    lastQuery = q;
    if (chip) { chip.remove(); chip = null; }
    if (!q) return;
    chip = document.createElement('div');
    chip.id = 'baalvion-research-chip';
    const shadow = chip.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = ':host{all:initial}button{position:fixed;right:18px;bottom:68px;z-index:2147482999;display:flex;gap:8px;align-items:center;padding:9px 14px;border:1px solid #d5d5e2;border-radius:999px;background:#fff;color:#0a0a14;font:600 13px system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 18px rgb(30 20 110 / 18%)}button:hover{border-color:#5b3df5}span{color:#5b3df5}@media (prefers-color-scheme:dark){button{background:#15151f;color:#f4f4fb;border-color:#33334f}}';
    const button = document.createElement('button');
    button.type = 'button';
    const label = document.createElement('span');
    label.textContent = 'Check opportunity';
    const text = document.createElement('b');
    text.textContent = `“${q.length > 28 ? `${q.slice(0, 27)}…` : q}”`;
    button.append(label, text);
    button.addEventListener('click', () => panel.check(q));
    shadow.append(style, button);
    document.documentElement.append(chip);
  }
  syncChip();
  window.addEventListener('yt-navigate-finish', syncChip);
  window.addEventListener('popstate', syncChip);
  setInterval(syncChip, 1500);
})();
