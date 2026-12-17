// Run: node --test test/
import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

const S = createRequire(import.meta.url)('../src/shared.js');

test('the keyword is read from a YouTube search address, and from nowhere else', () => {
  assert.equal(S.queryFromUrl('https://www.youtube.com/results?search_query=meal+prep'), 'meal prep');
  assert.equal(S.queryFromUrl('https://www.youtube.com/results?search_query=%20%20Budget%20%20TIPS%20'), 'Budget TIPS');
  assert.equal(S.queryFromUrl('https://www.youtube.com/watch?v=abc'), '');
  assert.equal(S.queryFromUrl('https://evil.example/results?search_query=x'), '');
  assert.equal(S.queryFromUrl('not an address'), '');
  assert.equal(S.queryFromUrl('https://www.youtube.com/results?search_query=' + 'a'.repeat(200)).length, 80);
});

test('a title becomes a short keyword', () => {
  assert.equal(S.keywordFromTitle('How to STOP Overspending Without Feeling Miserable | Girish Lakhotia'), 'how to stop overspending without');
  assert.equal(S.keywordFromTitle('  Budget tips!! '), 'budget tips');
  assert.equal(S.keywordFromTitle(''), '');
});

test('Studio and watch titles are found by whichever selector matches, and a missing page gives an empty answer', () => {
  const doc = (map) => ({ querySelector: (s) => { if (s === 'throws') throw new Error('bad'); return map[s] ?? null; } });
  assert.equal(S.studioTitle(doc({ '#title-textarea #textbox': { textContent: '  My new video  ' } })), 'My new video');
  assert.equal(S.studioTitle(doc({ 'input#title': { value: 'From an input' } })), 'From an input');
  assert.equal(S.studioTitle(doc({})), '');
  assert.equal(S.studioTitle(doc({ '#title-textarea #textbox': { textContent: ' ' } })), '', 'an empty box is not a title');
  assert.equal(S.watchTitle(doc({ 'h1.title': { textContent: 'Watching this' } })), 'Watching this');
});

test('countries give their search language, and hashtags are tidy', () => {
  assert.equal(S.languageFor('BR'), 'pt');
  assert.equal(S.languageFor('ZZ'), 'en');
  assert.equal(S.hashtagLine([{ tag: 'personal finance' }, { tag: 'personalfinance' }, { tag: 'budgeting' }]), '#personalfinance #budgeting');
  assert.equal(S.short(1500000), '1.5M');
  assert.equal(S.short(null), '—');
});

test('title checks say what was seen, and stay quiet on an empty title', () => {
  assert.deepEqual(S.titleChecks('', 'x'), []);
  const good = S.titleChecks('How to stop overspending without a strict budget', 'stop overspending');
  assert.ok(good.every((c) => c.ok), JSON.stringify(good));
  const bad = S.titleChecks('BUY THIS NOW!!! THE BEST EVER THING YOU WILL SEE TODAY IN YOUR WHOLE LIFE, GUARANTEED OR YOUR MONEY BACK AND MORE, NO QUESTIONS ASKED AT ALL, EVER, PROMISE!!!', 'budget');
  const labels = bad.filter((c) => !c.ok).map((c) => c.label);
  assert.ok(labels.includes('Too long') && labels.includes('Keyword missing') && labels.includes('Mostly capitals') && labels.includes('Many ! or ?'), labels.join());
  assert.ok(S.titleChecks('Short', 'short').some((c) => c.label === 'Short title'));
  assert.ok(S.titleChecks('A rather long opening before we reach the budget topic itself', 'budget').some((c) => c.label === 'Keyword late in the title'));
});

test('the save link goes to the account page with the keyword, and is encoded', () => {
  const url = new URL(S.saveLink('https://research.baalvion.com/', 'a&b=c d', 'IN', 'en'));
  assert.equal(url.pathname, '/account');
  assert.equal(url.searchParams.get('save'), 'a&b=c d');
  assert.equal(url.searchParams.get('country'), 'IN');
  assert.equal(url.origin, 'https://research.baalvion.com');
});

test('connection codes are read the way the server reads them', () => {
  assert.equal(S.cleanCode('abcd-2345'), 'ABCD2345');
  assert.equal(S.cleanCode(' ABCD 2345 '), 'ABCD2345');
  for (const bad of ['', 'hello', 'ABCD-234', 'ABCD-23456', 'ABCD-O123', 'ABCD-1234', null, undefined]) assert.equal(S.cleanCode(bad), '', String(bad));
});

test('the account line and the near-limit prompt use only what the server said', () => {
  const me = { name: 'Creator Pro', saved_used: 3, saved_limit: 200 };
  assert.equal(S.accountLine(me), 'Creator Pro · saved 3 of 200');
  assert.equal(S.accountLine(null), '');
  assert.equal(S.nearLimit({ saved_used: 179, saved_limit: 200 }), false);
  assert.equal(S.nearLimit({ saved_used: 180, saved_limit: 200 }), true);
  assert.equal(S.nearLimit({ saved_used: 2, saved_limit: 2 }), true);
  assert.equal(S.nearLimit(null), false);
  assert.equal(S.nearLimit({ saved_used: 0, saved_limit: 0 }), false);
});

const row = (id, subs, views, seconds = 600) => ({ id, title: `t ${id}`, channel: 'c', subs, views, seconds });
const result = (over = {}) => ({ small_wins: 3, shorts_share: 20, typical_minutes: 12, related: [{ phrase: 'budget for beginners' }], verdict: { verdict: 'enter', checks: [] }, ranking: [row('aaaaaaaaaaa', 5000, 40000), row('bbbbbbbbbbb', 90000, 12000), row('ccccccccccc', 2000000, 900000), row('ddddddddddd', 3000, 500), row('eeeeeeeeeee', 8000, 20000, 90)], ...over });

test('winners are small channels with real views on long videos, biggest first, and need a valid video id', () => {
  const w = S.smallWinners(result());
  assert.deepEqual(w.map((x) => x.id), ['aaaaaaaaaaa', 'bbbbbbbbbbb']);
  assert.deepEqual(S.smallWinners(result({ ranking: [row('bad id', 5000, 40000)] })), []);
  assert.deepEqual(S.smallWinners(null), []);
});

test('the plain verdict only says what the result says', () => {
  const v = S.plainVerdict(result());
  assert.equal(v.headline, 'Worth a try');
  assert.match(v.lines[0], /^2 videos from channels under 100K/);
  assert.match(v.lines[1], /12 minutes/);
  assert.match(v.next, /make one video/);
  const shorts = S.plainVerdict(result({ shorts_share: 60 }));
  assert.match(shorts.lines[1], /60% of the results are Shorts/);
  const hard = S.plainVerdict(result({ verdict: { verdict: 'avoid', checks: [{ id: 'giants', ok: false, title: 'Not owned by giants', detail: '70% of the top 10 are over 1M.' }] }, ranking: [row('ccccccccccc', 2000000, 900000)] }));
  assert.match(hard.lines[0], /^No channel under 100K/);
  assert.match(hard.lines.join(' '), /What holds it back: not owned by giants/);
  assert.match(hard.next, /"budget for beginners"/);
  assert.equal(S.plainVerdict(null), null);
});

test('a channel is set beside the winners with plain facts, and nothing is said without numbers', () => {
  const c = S.compareWithChannel(result(), { connected: true, title: 'Mine', subs: 18000, typical_views: 4000 });
  assert.equal(c.title, 'Mine');
  assert.match(c.lines[0], /usual video gets about 4K views.*middle figure of 26K, about 6\.5× yours/);
  assert.match(c.lines[1], /5K to 90K subscribers; you have 18K, inside that range/);
  assert.match(S.compareWithChannel(result(), { connected: true, title: 'M', subs: 1000, typical_views: 90000 }).lines.join(' '), /less than you usually get.*fewer than any/);
  assert.equal(S.compareWithChannel(result(), { connected: false }), null);
  assert.equal(S.compareWithChannel(result({ ranking: [row('aaaaaaaaaaa', 5000, 40000)] }), { connected: true, title: 'M', subs: 1, typical_views: 1 }), null, 'one winner is too few to compare against');
  assert.equal(S.compareWithChannel(result(), { connected: true, title: 'M', subs: null, typical_views: null }), null);
});

test('winner views replace the all-results median, and need two winners', () => {
  assert.equal(S.winnerViews(result()), 26000);
  assert.equal(S.winnerViews(result({ ranking: [row('aaaaaaaaaaa', 5000, 40000)] })), null);
});

test('related phrases are plain text, trimmed and capped at six', () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ phrase: ` phrase ${i} `, videos: i + 1, small_wins: 0 }));
  const out = S.relatedPhrases({ related: [{ phrase: '' }, null, ...many] });
  assert.equal(out.length, 6);
  assert.equal(out[0].phrase, 'phrase 0');
  assert.deepEqual(S.relatedPhrases({}), []);
});

test('tracking compares the last saved score with the check just made', () => {
  const d = { q: 'Meal Prep', region: 'US', language: 'en', score: 55 };
  assert.equal(S.sameKeyword({ q: 'meal  prep', region: 'US', language: 'en' }, d), true);
  assert.equal(S.sameKeyword({ q: 'meal prep', region: 'GB', language: 'en' }, d), false);
  assert.match(S.trackingLine({ score: 51 }, d), /was 51 when last saved, now 55 \(\+4\)/);
  assert.match(S.trackingLine({ score: 55 }, d), /the same as when last saved/);
  assert.match(S.trackingLine({ score: 60 }, d), /\(-5\)/);
  assert.match(S.trackingLine({ score: null }, d), /first score is recorded/);
  assert.equal(S.trackingLine(null, d), null);
});

test('the niche view keeps to what the answers hold, six at most, and drops bad video ids', () => {
  const rising = { items: Array.from({ length: 8 }, (_, i) => ({ q: `  niche ${i} `, from: { score: 40 }, to: { score: 60, small_wins: 3 }, days: 9, wins_change: 2, score_change: 20 })) };
  const niches = { items: [{ q: 'a', verdict: 'enter', score: 70, small_wins: 5 }, { q: 'b', verdict: 'avoid', score: 20, small_wins: 0 }, { q: 'c', verdict: 'enter', score: 66, small_wins: 3 }] };
  const outliers = { items: [{ id: 'aaaaaaaaaaa', title: 'x'.repeat(200), channel: 'c', subs: 900, views: 20000, times_channel_size: 22, keyword: 'k' }, { id: 'bad id', title: 't', channel: 'c', subs: 1, views: 1, times_channel_size: 3, keyword: 'k' }] };
  const v = S.nicheSections({ rising, niches, outliers });
  assert.equal(v.rising.length, 6);
  assert.equal(v.rising[0].q, 'niche 0');
  assert.equal(v.rising[0].from, 40);
  assert.deepEqual(v.open.map((o) => o.q), ['a', 'c']);
  assert.equal(v.judged, 3);
  assert.equal(v.winners.length, 1);
  assert.equal(v.winners[0].title.length, 90);
  assert.deepEqual(S.nicheSections({}), { rising: [], open: [], winners: [], judged: 0 });
});

// 2026-12-15 12:00 UTC, so no daylight saving in the US and India is plainly +5:30.
const AT = Date.UTC(2026, 11, 15, 12);

test('a video is shown in its own country and in the reader time, in plain words', () => {
  const v = { published: '2026-12-15T09:00:00Z', country: 'US' };
  assert.equal(S.postedLine(v, 'Asia/Kolkata', AT), 'Posted Tue 4:00 AM (night) in the US (Eastern time) = Tue 2:30 PM your time.');
  assert.equal(S.postedLine({ published: '2026-12-15T09:00:00Z', country: null }, 'Asia/Kolkata', AT), 'Posted Tue 2:30 PM your time (afternoon).');
  assert.equal(S.postedLine({ published: 'nope', country: 'US' }, 'UTC', AT), '');
  assert.match(S.postedLine({ published: '2026-12-15T09:00:00Z', country: 'IN' }, 'Asia/Kolkata', AT), /in India and for you/);
});

test('an hour in UTC is moved into any zone, with the day shift', () => {
  assert.deepEqual(S.utcHourIn(22, 'Asia/Kolkata', AT), { text: '3:30 AM', shift: 1, hour: 3 });
  assert.deepEqual(S.utcHourIn(9, 'America/New_York', AT), { text: '4:00 AM', shift: 0, hour: 4 });
});

test('best posting time is given for the country and on the reader clock, with the honest nudge', () => {
  const d = { times: { enough: true, local_offset_hours: -6, days: [{ day: 'Tuesday' }, { day: 'Thursday' }], hours: [{ hour: 18, videos: 5 }, { hour: 12, videos: 3 }] } };
  const a = S.bestTimeAdvice(d, 'US', 'Asia/Kolkata', AT);
  assert.match(a.lines[0], /Winners in the US \(Eastern time\) most often posted on Tue and Thu around 6:00 PM or 12:00 PM their time/);
  assert.match(a.lines[1], /5:30 AM or 11:30 PM/);
  assert.match(a.nudge, /does not guarantee views|it does not guarantee views/i);
  assert.equal(S.bestTimeAdvice({ times: { enough: false } }, 'US', 'UTC', AT), null);
  assert.equal(S.bestTimeAdvice(d, 'XX', 'UTC', AT), null);
});

test('a channel pattern reads in plain sentences with its own country time and the reader time', () => {
  const p = { enough: true, sample: 20, span_days: 70, per_week: 2, hours_utc: [{ hour: 9 }], best_hours_utc: [{ hour: 9 }], days_utc: [{ day: 2 }, { day: 5 }], shorts_share: 20, long: { median_minutes: 10 }, shapes: [{ label: 'A number in the title', times: 2.5, videos: 10 }], note: 'n' };
  const lines = S.patternLines(p, 'IN', 'America/New_York', AT);
  assert.equal(lines[0], 'Posts about 2 videos a week (20 videos over 70 days).');
  assert.equal(lines[1], 'Mostly on Tue and Fri, around 2:30 PM in India = 4:00 AM your time.');
  assert.equal(lines[2], '80% long videos, usually about 10 min; 20% Shorts.');
  assert.equal(lines[3], 'A number in the title: 2.5× the middle views of its other videos (10 videos).');
  assert.deepEqual(S.patternLines({ enough: false, note: 'too few' }, 'IN', 'UTC', AT), ['too few']);
});

const exp = (phrase, videos, wins, med, opening = 'open') => ({ phrase, videos, small_wins: wins, median_views: med, opening });

test('gaps are the open phrases with at least three videos, most small-channel wins first, five at most', () => {
  const d = { expansion: { items: [exp('a b', 3, 1, 100), exp('c d', 4, 3, 50), exp('e f', 2, 2, 999), exp('g h', 5, 3, 900, 'crowded'), ...Array.from({ length: 6 }, (_, i) => exp(`x${i} y`, 3, 1, 10 + i))] } };
  const g = S.gapPhrases(d);
  assert.equal(g.length, 5);
  assert.equal(g[0].phrase, 'c d');
  assert.ok(!g.some((x) => x.phrase === 'e f' || x.phrase === 'g h'));
  assert.deepEqual(S.gapPhrases({}), []);
});

test('the speed window reads in plain sentences from the counts, and never from nothing', () => {
  const pulling = [{ id: 'aaaaaaaaaaa', title: 'hot video', channel: 'c', views: 4000, published: '2026-12-13T09:00:00Z', country: null }];
  const open = S.windowView({ window: { state: 'open', uploads_7d: 3, pulling, note: 'n' } }, 'UTC', AT);
  assert.equal(open.headline, 'Speed window: open');
  assert.match(open.lines[0], /at least 3×.*only 3 new videos went out in the last 7 days/);
  assert.match(open.lines[1], /one of about 4 new ones/);
  assert.equal(open.videos.length, 1);
  assert.equal(S.windowView({ window: { state: 'crowded', uploads_7d: 9, pulling } }, 'UTC', AT).headline, 'Strong pull, crowded week');
  assert.match(S.windowView({ window: { state: 'quiet', uploads_7d: 1, pulling: [] } }, 'UTC', AT).lines[0], /No video from the last 7 days is pulling/);
  assert.equal(S.windowView({ window: { state: 'not_enough', note: 'Too few' } }, 'UTC', AT).lines[0], 'Too few');
  assert.equal(S.windowView({}, 'UTC', AT), null);
});
