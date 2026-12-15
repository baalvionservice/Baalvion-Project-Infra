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

  /**
   * Plain checks on a title, computed on the person's computer only. These are well-known good habits, not ranking rules:
   * nobody outside YouTube knows how it ranks, so each line says what was seen and why it can help.
   */
  function titleChecks(title, keyword) {
    // Titles may be up to 100 characters, longer than a keyword, so they are not cut to keyword length here.
    const t = String(title ?? '').replace(/\s+/g, ' ').trim();
    if (t.length < 2) return [];
    const kw = normalise(keyword).toLowerCase();
    const lower = t.toLowerCase();
    const letters = t.replace(/[^A-Za-z]/g, '');
    const upper = letters.length >= 8 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.6;
    const at = kw ? lower.indexOf(kw) : -1;
    const out = [];
    out.push(t.length > 100
      ? { ok: false, label: 'Too long', detail: `${t.length} characters; YouTube allows 100 at most.` }
      : t.length > 70
        ? { ok: false, label: 'Long title', detail: `${t.length} characters. Long titles are often cut off in search and on phones; around 40–70 reads fully.` }
        : t.length < 25
          ? { ok: false, label: 'Short title', detail: `${t.length} characters. There is room to say more about what the viewer gets.` }
          : { ok: true, label: 'Good length', detail: `${t.length} characters.` });
    if (kw) {
      out.push(at === -1
        ? { ok: false, label: 'Keyword missing', detail: `"${kw}" does not appear in the title. Viewers searching for it look for those words.` }
        : at <= Math.max(20, Math.floor(t.length / 2))
          ? { ok: true, label: 'Keyword near the start', detail: 'Words at the front are the most likely to be seen if the title is cut off.' }
          : { ok: false, label: 'Keyword late in the title', detail: 'It may be cut off in search. Consider moving it nearer the start.' });
    }
    out.push(upper ? { ok: false, label: 'Mostly capitals', detail: 'Long runs of capitals are harder to read and can look like spam.' } : { ok: true, label: 'Normal capitals', detail: 'Easy to read.' });
    out.push((t.match(/[!?]/g) || []).length > 2 ? { ok: false, label: 'Many ! or ?', detail: 'More than two can look like clickbait.' } : { ok: true, label: 'Calm punctuation', detail: 'Nothing that looks like clickbait.' });
    return out;
  }

  /** The address that opens the person's account on the site and saves this keyword there (the site asks them to sign in first). */
  const saveLink = (base, q, region, language) => `${String(base).replace(/[/]$/, '')}/account?${new URLSearchParams({ save: normalise(q), country: region, lang: language })}`;

  /** A connection code as typed (any case, with or without the dash), or '' if it cannot be one. Same alphabet as the server's. */
  const cleanCode = (raw) => {
    const c = String(raw ?? '').toUpperCase().replace(/[\s-]/g, '');
    return /^[A-HJ-NP-Z2-9]{8}$/.test(c) ? c : '';
  };
  /** One line about the connected account, for the panel. */
  const accountLine = (me) => (me ? `${me.name} · saved ${me.saved_used} of ${me.saved_limit}` : '');
  /** True when the account is within 10% of, or at, its saved-keyword limit: the moment to mention upgrading. */
  const nearLimit = (me) => Boolean(me) && me.saved_limit > 0 && me.saved_used >= Math.floor(me.saved_limit * 0.9);

  const SMALL_CHANNEL = 100000;
  /** Videos from channels under 100K subscribers that already have 10,000 views or more, longest-running first by views. Same rule the site uses. */
  const smallWinners = (d) => ((d && d.ranking) || [])
    .filter((r) => r && r.seconds > 180 && typeof r.subs === 'number' && r.subs < SMALL_CHANNEL && r.views >= 10000 && /^[\w-]{11}$/.test(String(r.id)))
    .sort((a, b) => b.views - a.views);

  const HEAD = { enter: 'Worth a try', wait: 'Possible, with a catch', avoid: 'Hard right now', unclear: 'Not enough to judge' };
  /** A few plain sentences about a result, each built from a number in it. Nothing is added that the result does not say. */
  function plainVerdict(d) {
    if (!d) return null;
    const v = (d.verdict && d.verdict.verdict) || 'unclear';
    const lines = [];
    const wins = smallWinners(d).length;
    lines.push(wins > 0
      ? `${wins} ${wins === 1 ? 'video' : 'videos'} from channels under 100K subscribers already have 10,000+ views here.`
      : 'No channel under 100K subscribers has broken through with 10,000+ views here yet.');
    if (typeof d.shorts_share === 'number' && d.shorts_share >= 50) lines.push(`About ${d.shorts_share}% of the results are Shorts, so a Short is a fair first test.`);
    else if (d.typical_minutes) lines.push(`Long videos here run about ${d.typical_minutes} minutes.`);
    const failed = ((d.verdict && d.verdict.checks) || []).find((c) => !c.ok && c.id !== 'sample');
    if (v !== 'enter' && v !== 'unclear' && failed) lines.push(`What holds it back: ${failed.title.toLowerCase()}. ${failed.detail}`);
    const narrow = (d.related || []).find((r) => r && r.phrase);
    const next = v === 'enter' ? 'Next: make one video on this and compare its views with the winners below.'
      : narrow ? `Next: try a narrower phrase, such as "${narrow.phrase}".` : v === 'unclear' ? 'Next: try a more specific phrase.' : 'Next: look at the winners below before you decide.';
    return { headline: HEAD[v] || HEAD.unclear, verdict: v, lines, next };
  }

  const midOf = (list) => { const s = list.slice().sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
  /** The person's own channel set beside the small-channel winners of a keyword. Null when either side lacks the numbers. */
  function compareWithChannel(d, ch) {
    const winners = smallWinners(d);
    if (!ch || !ch.connected || winners.length < 2) return null;
    const lines = [];
    const win = midOf(winners.map((w) => w.views));
    if (ch.typical_views > 0) {
      const ratio = win / ch.typical_views;
      lines.push(`Your usual video gets about ${short(ch.typical_views)} views. The small-channel winners here got a middle figure of ${short(win)}${ratio >= 1.2 ? `, about ${ratio.toFixed(1)}× yours.` : ratio <= 0.8 ? ', less than you usually get.' : ', about what you usually get.'}`);
    }
    if (typeof ch.subs === 'number') {
      const lo = Math.min(...winners.map((w) => w.subs)); const hi = Math.max(...winners.map((w) => w.subs));
      lines.push(`These winners have ${short(lo)} to ${short(hi)} subscribers; you have ${short(ch.subs)}${ch.subs < lo ? ', fewer than any of them.' : ch.subs > hi ? ', more than any of them.' : ', inside that range.'}`);
    }
    return lines.length ? { title: ch.title, lines } : null;
  }

  /** The middle views figure of the small-channel winners, or null with fewer than two. This replaces the all-results median, which a pile of tiny videos drags far below what winners get. */
  const winnerViews = (d) => { const w = smallWinners(d); return w.length >= 2 ? midOf(w.map((x) => x.views)) : null; };
  /** Phrases from the result worth checking next, most videos first, at most six. Each is plain text, never markup. */
  const relatedPhrases = (d) => ((d && d.related) || []).filter((r) => r && typeof r.phrase === 'string' && r.phrase.trim().length >= 2).slice(0, 6).map((r) => ({ phrase: normalise(r.phrase), videos: r.videos || 0, small_wins: r.small_wins || 0 }));
  const sameKeyword = (item, d) => Boolean(item) && Boolean(d) && normalise(item.q).toLowerCase() === normalise(d.q).toLowerCase() && item.region === d.region && item.language === d.language;
  /** How a saved keyword's last recorded score compares with the check just made. Null when there is nothing to compare. */
  function trackingLine(item, d) {
    if (!item || !d || typeof d.score !== 'number') return null;
    if (typeof item.score !== 'number') return 'Tracking. Your first score is recorded when you update it.';
    const diff = d.score - item.score;
    return diff === 0 ? `Tracking. Score now ${d.score}, the same as when last saved.` : `Tracking. Score was ${item.score} when last saved, now ${d.score} (${diff > 0 ? '+' : ''}${diff}).`;
  }

  /** What the niche view shows from the three site answers: at most six of each, only what each answer actually holds. */
  function nicheSections({ rising, niches, outliers }) {
    const risingItems = ((rising && rising.items) || []).slice(0, 6).map((r) => ({ q: normalise(r.q), from: r.from.score, to: r.to.score, days: r.days, wins: r.to.small_wins, wins_change: r.wins_change, score_change: r.score_change }));
    const open = ((niches && niches.items) || []).filter((n) => n.verdict === 'enter').slice(0, 6).map((n) => ({ q: normalise(n.q), score: n.score, small_wins: n.small_wins }));
    const judged = ((niches && niches.items) || []).length;
    const winners = ((outliers && outliers.items) || []).filter((v) => /^[\w-]{11}$/.test(String(v.id))).slice(0, 6)
      .map((v) => ({ id: v.id, title: String(v.title).slice(0, 90), channel: String(v.channel).slice(0, 40), subs: v.subs, views: v.views, times: v.times_channel_size, keyword: normalise(v.keyword) }));
    return { rising: risingItems, open, winners, judged };
  }

  const api = { nicheSections, winnerViews, relatedPhrases, sameKeyword, trackingLine, smallWinners, plainVerdict, compareWithChannel, cleanCode, accountLine, nearLimit, titleChecks, saveLink, COUNTRIES, normalise, languageFor, queryFromUrl, studioTitle, watchTitle, keywordFromTitle, short, hashtagLine, OPENING };
  root.BaalvionShared = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
