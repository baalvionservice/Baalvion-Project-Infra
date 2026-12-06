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
