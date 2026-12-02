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
