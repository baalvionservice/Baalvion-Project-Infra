// Run: node --test src/lib/
import assert from 'node:assert/strict';
import test from 'node:test';
import { check, tones, wrap } from './thumbnail.ts';
import { currencyFor, perMonth, yearlySaving } from './pricing.ts';

const good = { width: 3840, height: 2160, bytes: 900_000, type: 'image/jpeg', brightness: 120, contrast: 60 };
const titles = (f) => check({ ...good, ...f }).filter((x) => x.level === 'watch').map((x) => x.title);

test('a full-size 16:9 picture raises nothing', () => assert.deepEqual(titles({}), []));
test("YouTube's size, shape, format and weight rules", () => {
  assert.deepEqual(titles({ width: 639, height: 359 }), ['Too narrow for YouTube']);
  assert.deepEqual(titles({ width: 640, height: 360 }), ['Small picture']);
  assert.deepEqual(titles({ width: 1280, height: 720 }), []);
  assert.deepEqual(titles({ width: 2000, height: 2000 }), ['Shape is not 16:9']);
  assert.deepEqual(titles({ type: 'image/webp' }), ['Save it as JPG or PNG']);
  assert.deepEqual(titles({ bytes: 50 * 1048576 + 1 }), ['File is too large']);
});
test('brightness and contrast are measured from the pixels', () => {
  const black = new Array(40).fill(0).map((_, i) => (i % 4 === 3 ? 255 : 0));
  assert.deepEqual(tones(black), { brightness: 0, contrast: 0 });
  const half = tones([...black, ...black.map(() => 255)]); // half black, half white: the average sits on 127.5
  assert.ok(Math.abs(half.brightness - 127.5) <= 0.5 && half.contrast === 128);
  assert.deepEqual(titles({ brightness: 20, contrast: 10 }), ['Very dark', 'Low contrast']);
});
test('headlines wrap without losing words', () => {
  const m = (s) => s.length;
  assert.deepEqual(wrap('one two three four', 9, m), ['one two', 'three', 'four']);
  assert.deepEqual(wrap('a\nextraordinarily b', 5, m), ['a', 'extraordinarily', 'b']);
  assert.deepEqual(wrap('   ', 5, m), []);
});

const prices = [{ id: 1, currency: 'INR', interval: 'month', amount_minor: 49900 }, { id: 2, currency: 'INR', interval: 'year', amount_minor: 399900 }, { id: 3, currency: 'USD', interval: 'month', amount_minor: 1200 }];
test('yearly saving comes only from the two real prices', () => {
  assert.deepEqual(yearlySaving(prices, 'INR'), { amount: 198900, percent: 33 });
  assert.equal(yearlySaving(prices, 'USD'), null);
  assert.equal(yearlySaving([{ ...prices[0], amount_minor: 100 }, prices[1]], 'INR'), null);
  assert.equal(perMonth(399900), 33325);
  assert.equal(perMonth(499900), 41659);
});
test('a closed currency is never shown', () => {
  assert.equal(currencyFor(prices, 'INR', []), 'INR');
  assert.equal(currencyFor(prices, 'INR', ['INR']), 'USD');
  assert.equal(currencyFor(prices.slice(0, 2), 'USD', ['INR']), null);
});

import { checkTitle } from './title.ts';
const t = (title, kw) => checkTitle(title, kw);
const names = (list, level) => list.filter((x) => x.level === level).map((x) => x.title);

test('title: a clear title of comfortable length has no warnings', () => {
  const r = t('How to stop overspending in 5 steps', 'stop overspending');
  assert.deepEqual(names(r, 'watch'), []);
  assert.ok(names(r, 'good').includes('Length is comfortable'));
});

test('title: length rules, empty and over YouTube limit', () => {
  assert.deepEqual(t('   '), []);
  assert.ok(names(t('Budget tips'), 'watch').includes('Very short'));
  assert.ok(names(t('word '.repeat(10) + 'about saving more money each month now'), 'watch').includes('May be cut off'));
  assert.ok(names(t('a'.repeat(101)), 'watch').includes('Too long for YouTube'));
});

test('title: keyword up front, late, partial and missing', () => {
  assert.ok(names(t('Stop overspending with this simple plan', 'stop overspending'), 'good').includes('The keyword is up front'));
  assert.ok(names(t('A simple plan that helps you to finally stop overspending', 'stop overspending'), 'info').includes('The keyword comes late'));
  assert.ok(names(t('How to stop wasting and overspending money', 'stop overspending'), 'watch').includes('Only part of the keyword is used'));
  assert.ok(names(t('My favourite budgeting habits for beginners', 'stop overspending'), 'watch').includes('The keyword is missing'));
  assert.ok(!t('My favourite budgeting habits for beginners').some((x) => /keyword/i.test(x.title)));
});

test('title: capitals, marks, repeats, long words and info notes', () => {
  assert.ok(names(t('THE BEST WAY TO SAVE MONEY EVERY MONTH'), 'watch').includes('Mostly capital letters'));
  assert.ok(names(t('You will not believe this!!'), 'watch').includes('Lots of exclamation or question marks'));
  assert.ok(names(t('Budget tips for a better budget plan'), 'watch').includes('Words repeat'));
  assert.ok(names(t('Understanding extraordinary financial responsibilities'), 'watch').includes('Long words'));
  assert.ok(names(t('7 ways to save money this year?'), 'info').includes('Has a number'));
  assert.ok(names(t('7 ways to save money this year?'), 'info').includes('Asks a question'));
  assert.ok(!names(t('Ünïcode títles with accents work fine here'), 'watch').includes('Mostly capital letters'));
});
