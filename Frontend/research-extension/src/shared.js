// Small pure helpers, shared by the page script and the tests. No access to the page's data beyond what a person typed or searched.
(function (root) {
  const COUNTRIES = [
    ['US', 'United States', 'en'], ['IN', 'India', 'en'], ['GB', 'United Kingdom', 'en'], ['CA', 'Canada', 'en'], ['AU', 'Australia', 'en'],
    ['DE', 'Germany', 'de'], ['FR', 'France', 'fr'], ['ES', 'Spain', 'es'], ['IT', 'Italy', 'it'], ['BR', 'Brazil', 'pt'], ['MX', 'Mexico', 'es'],
    ['AR', 'Argentina', 'es'], ['ID', 'Indonesia', 'id'], ['PH', 'Philippines', 'en'], ['VN', 'Vietnam', 'vi'], ['TH', 'Thailand', 'th'],
    ['MY', 'Malaysia', 'en'], ['SG', 'Singapore', 'en'], ['PK', 'Pakistan', 'en'], ['BD', 'Bangladesh', 'en'], ['NG', 'Nigeria', 'en'],
    ['ZA', 'South Africa', 'en'], ['EG', 'Egypt', 'ar'], ['SA', 'Saudi Arabia', 'ar'], ['AE', 'United Arab Emirates', 'ar'], ['TR', 'Turkey', 'tr'],
    ['RU', 'Russia', 'ru'], ['JP', 'Japan', 'ja'], ['KR', 'South Korea', 'ko'], ['NZ', 'New Zealand', 'en'],
  ];

  const normalise = (q) => String(q ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const languageFor = (region) => (COUNTRIES.find((c) => c[0] === region) || [])[2] || 'en';

  /** The keyword in a YouTube search address, or ''. */
  function queryFromUrl(href) {
    try {
      const url = new URL(href);
      if (url.hostname === 'www.youtube.com' && url.pathname === '/results') return normalise(url.searchParams.get('search_query'));
    } catch { /* not an address */ }
    return '';
  }

  // Where Studio keeps the title a person is typing. Studio changes its page often, so several are tried; if none match, the person types the keyword.
  const STUDIO_TITLE = ['#title-textarea #textbox', 'ytcp-social-suggestions-textbox#title-textarea [contenteditable]', '#basics #title-textarea [contenteditable]', 'input#title'];
  const WATCH_TITLE = ['h1.ytd-watch-metadata yt-formatted-string', 'h1.title yt-formatted-string', 'h1.title'];

  function firstText(doc, selectors) {
    for (const selector of selectors) {
      let el = null;
      try { el = doc.querySelector(selector); } catch { /* a selector this browser does not understand */ }
      const text = el && (typeof el.value === 'string' && el.value ? el.value : el.textContent);
      if (text && text.trim().length >= 2) return normalise(text);
    }
    return '';
  }
  const studioTitle = (doc) => firstText(doc, STUDIO_TITLE);
  const watchTitle = (doc) => firstText(doc, WATCH_TITLE);

  /** A title is a sentence; a keyword is its first few meaningful words. */
  function keywordFromTitle(title) {
    const words = normalise(title).replace(/[#|:–—\-!?"“”()[\]]/g, ' ').split(/\s+/).filter(Boolean);
    return words.slice(0, 5).join(' ').toLowerCase();
  }

  const short = (n) => (n === null || n === undefined ? '—' : n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));
  const hashtagLine = (tags, max = 10) => [...new Set((tags || []).map((t) => String(t.tag).replace(/\s+/g, '')))].slice(0, max).map((t) => `#${t}`).join(' ');
  const OPENING = { good: ['Good opening', '#0b7a54'], possible: ['Possible opening', '#8f5200'], hard: ['Hard to break into', '#b02a22'] };

  const api = { COUNTRIES, normalise, languageFor, queryFromUrl, studioTitle, watchTitle, keywordFromTitle, short, hashtagLine, OPENING };
  root.BaalvionShared = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
