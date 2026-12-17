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

  // ---- when things were posted, in the reader's own time ----
  // One main time zone per country (large countries have several, so the label says which). Used only to show a clock time.
  const ZONES = {
    IN: ['Asia/Kolkata', 'India'], US: ['America/New_York', 'the US (Eastern time)'], GB: ['Europe/London', 'the UK'], CA: ['America/Toronto', 'Canada (Eastern time)'],
    AU: ['Australia/Sydney', 'Australia (Sydney time)'], DE: ['Europe/Berlin', 'Germany'], FR: ['Europe/Paris', 'France'], ES: ['Europe/Madrid', 'Spain'], IT: ['Europe/Rome', 'Italy'],
    BR: ['America/Sao_Paulo', 'Brazil'], MX: ['America/Mexico_City', 'Mexico'], AR: ['America/Argentina/Buenos_Aires', 'Argentina'], ID: ['Asia/Jakarta', 'Indonesia'],
    PH: ['Asia/Manila', 'the Philippines'], VN: ['Asia/Ho_Chi_Minh', 'Vietnam'], TH: ['Asia/Bangkok', 'Thailand'], MY: ['Asia/Kuala_Lumpur', 'Malaysia'], SG: ['Asia/Singapore', 'Singapore'],
    PK: ['Asia/Karachi', 'Pakistan'], BD: ['Asia/Dhaka', 'Bangladesh'], NG: ['Africa/Lagos', 'Nigeria'], ZA: ['Africa/Johannesburg', 'South Africa'], EG: ['Africa/Cairo', 'Egypt'],
    SA: ['Asia/Riyadh', 'Saudi Arabia'], AE: ['Asia/Dubai', 'the UAE'], TR: ['Europe/Istanbul', 'Turkey'], RU: ['Europe/Moscow', 'Russia (Moscow time)'], JP: ['Asia/Tokyo', 'Japan'],
    KR: ['Asia/Seoul', 'South Korea'], NZ: ['Pacific/Auckland', 'New Zealand'],
  };
  const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const viewerZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };

  /** Minutes a zone is ahead of UTC at a moment (handles daylight saving). */
  function zoneOffsetMinutes(tz, at) {
    const p = {};
    for (const x of new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(at))) p[x.type] = Number(x.value);
    return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(at / 1000) * 1000) / 60000);
  }
  const clock = (h, m) => `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  const partOfDay = (h) => (h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 17 ? 'afternoon' : h >= 17 && h < 21 ? 'evening' : 'night');

  /** A moment as "Tue 9:00 AM" in a zone, plus the part of the day. */
  function stamp(at, tz) {
    const off = zoneOffsetMinutes(tz, at);
    const local = new Date(at + off * 60000);
    const h = local.getUTCHours(); const m = local.getUTCMinutes();
    return { text: `${DAY_NAMES[local.getUTCDay()]} ${clock(h, m)}`, part: partOfDay(h), day: local.getUTCDay() };
  }
  /** A clock hour in UTC, shown in a zone: { text, shift } where shift is -1, 0 or +1 days against UTC. */
  function utcHourIn(hourUtc, tz, at) {
    const total = hourUtc * 60 + zoneOffsetMinutes(tz, at);
    const shift = Math.floor(total / 1440);
    const mins = ((total % 1440) + 1440) % 1440;
    return { text: clock(Math.floor(mins / 60), mins % 60), shift, hour: Math.floor(mins / 60) };
  }
  const zoneOf = (country) => (country && ZONES[country]) || null;

  /** One plain line for a video: when it went out in its own country and in the reader's time. */
  function postedLine(video, tz, now) {
    const at = Date.parse(video && video.published);
    if (!Number.isFinite(at)) return '';
    const yours = stamp(at, tz);
    const theirs = zoneOf(video.country);
    if (!theirs) return `Posted ${yours.text} your time (${yours.part}).`;
    const there = stamp(at, theirs[0]);
    return there.text === yours.text ? `Posted ${yours.text} (${yours.part}) in ${theirs[1]} and for you.` : `Posted ${there.text} (${there.part}) in ${theirs[1]} = ${yours.text} your time.`;
  }

  const NUDGE = "Posting around then puts your video out when this country's viewers are most often online, as far as these winners show. It helps; it does not guarantee views.";
  /** When the winners of a keyword posted (their country's time, approximate), and what that is on the reader's clock. Null without enough winners. */
  function bestTimeAdvice(d, region, tz, now) {
    const t = d && d.times;
    const zone = zoneOf(region);
    if (!t || !t.enough || !zone || typeof t.local_offset_hours !== 'number' || !t.hours || !t.hours.length) return null;
    const lines = [];
    const days = (t.days || []).map((x) => String(x.day).slice(0, 3)).join(' and ');
    const slots = t.hours.slice(0, 2).map((h) => {
      const utc = (h.hour - t.local_offset_hours + 24) % 24; // local hour back to UTC (fractional offsets give half hours)
      const theirs = clock(h.hour, 0);
      const mine = utcHourIn(utc + (((h.hour - t.local_offset_hours) % 1) + 1) % 1, tz, now);
      return { theirs, mine: mine.text, shift: mine.shift };
    });
    lines.push(`Winners in ${zone[1]} most often posted${days ? ` on ${days}` : ''} around ${slots.map((s) => s.theirs).join(' or ')} their time.`);
    lines.push(`On your clock that is ${slots.map((s) => s.mine).join(' or ')}.`);
    return { lines, nudge: NUDGE };
  }

  /** A channel's posting pattern in plain sentences, with its usual hour shown in its own country's time and the reader's. */
  function patternLines(p, country, tz, now) {
    if (!p) return [];
    if (!p.enough) return [p.note];
    const lines = [];
    lines.push(`Posts about ${p.per_week} ${p.per_week === 1 ? 'video' : 'videos'} a week (${p.sample} videos over ${p.span_days} days).`);
    const hour = p.best_hours_utc && p.best_hours_utc.length ? p.best_hours_utc[0].hour : p.hours_utc[0].hour;
    const theirs = zoneOf(country);
    const mine = utcHourIn(hour, tz, now).text;
    const days = (p.days_utc || []).map((x) => DAY_NAMES[x.day]).join(' and ');
    lines.push(`Mostly on ${days}${theirs ? `, around ${utcHourIn(hour, theirs[0], now).text} in ${theirs[1]}` : ''} = ${mine} your time.`);
    lines.push(`${100 - p.shorts_share}% long videos${p.long.median_minutes ? `, usually about ${p.long.median_minutes} min` : ''}; ${p.shorts_share}% Shorts.`);
    for (const s of (p.shapes || []).slice(0, 2)) lines.push(`${s.label}: ${s.times}× the middle views of its other videos (${s.videos} videos).`);
    return lines;
  }

  /** Phrases inside a keyword where small channels already win and few videos exist: the under-served corners. Best first, at most five. */
  const gapPhrases = (d) => (((d && d.expansion && d.expansion.items) || []).filter((i) => i && i.opening === 'open' && i.videos >= 3 && typeof i.phrase === 'string')
    .sort((a, b) => b.small_wins - a.small_wins || b.median_views - a.median_views).slice(0, 5)
    .map((i) => ({ phrase: normalise(i.phrase), videos: i.videos, small_wins: i.small_wins, median_views: i.median_views })));

  /** Is there a speed window? Plain words from the counts in d.window, nothing added. */
  function windowView(d, tz, now) {
    const w = d && d.window;
    if (!w) return null;
    if (w.state === 'not_enough') return { state: w.state, headline: 'Window: not enough to judge', lines: [w.note || ''], videos: [] };
    const n = w.uploads_7d;
    const newOnes = `${n} new ${n === 1 ? 'video' : 'videos'}`;
    const videos = (w.pulling || []).filter((v) => /^[\w-]{11}$/.test(String(v.id))).slice(0, 2).map((v) => ({ id: v.id, title: String(v.title).slice(0, 90), line: `${String(v.channel).slice(0, 40)} · ${short(v.views)} views. ${postedLine(v, tz, now)}` }));
    if (w.state === 'open') return { state: w.state, headline: 'Speed window: open', videos, lines: [`Newer videos here are pulling at least 3× the views per hour of this keyword's usual video, and only ${newOnes} went out in the last 7 days.`, `A video made in the next 2 to 3 days would be one of about ${n + 1} new ones this week.`] };
    if (w.state === 'crowded') return { state: w.state, headline: 'Strong pull, crowded week', videos, lines: [`Newer videos are pulling well, but ${newOnes} went out in the last 7 days.`, 'A narrower phrase below is a better place to be early.'] };
    return { state: w.state, headline: 'Speed window: quiet', videos: [], lines: [`No video from the last 7 days is pulling unusually well here (${newOnes} went out).`] };
  }

  const api = { gapPhrases, windowView, viewerZone, zoneOf, postedLine, bestTimeAdvice, patternLines, utcHourIn, stamp, nicheSections, winnerViews, relatedPhrases, sameKeyword, trackingLine, smallWinners, plainVerdict, compareWithChannel, cleanCode, accountLine, nearLimit, titleChecks, saveLink, COUNTRIES, normalise, languageFor, queryFromUrl, studioTitle, watchTitle, keywordFromTitle, short, hashtagLine, OPENING };
  root.BaalvionShared = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
