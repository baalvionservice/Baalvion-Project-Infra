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
