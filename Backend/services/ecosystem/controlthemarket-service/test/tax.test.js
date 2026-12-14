'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { financialYear, gstParts, taxToDeduct } = require('../lib/tax');
const { signals } = require('../lib/signals');

test('the financial year starts on 1 April, India time', () => {
  assert.equal(financialYear(new Date('2027-03-31T18:29:00Z')), '2026-27');
  assert.equal(financialYear(new Date('2027-03-31T18:31:00Z')), '2027-28');
});

test('GST inside a received amount adds back to the total', () => {
  const same = gstParts(100_001, 18, '29ABCDE1234F1Z5', '29AAAAA0000A1Z5');
  assert.equal(same.taxable + same.cgst + same.sgst + same.igst, 100_001);
  assert.equal(same.igst, 0);
  const other = gstParts(118_000, 18, '29ABCDE1234F1Z5', '07AAAAA0000A1Z5');
  assert.deepEqual(other, { taxable: 100_000, cgst: 0, sgst: 0, igst: 18_000 });
});

test('tax is held back only past the limit, and catches up once', () => {
  const base = { percent: 1, threshold: 3_000_000 };
  assert.equal(taxToDeduct({ ...base, amount: 2_000_000, earlierGross: 0, earlierTax: 0 }), 0);
  assert.equal(taxToDeduct({ ...base, amount: 2_000_000, earlierGross: 2_000_000, earlierTax: 0 }), 40_000);
  assert.equal(taxToDeduct({ ...base, amount: 1_000_000, earlierGross: 4_000_000, earlierTax: 40_000 }), 10_000);
  assert.equal(taxToDeduct({ ...base, percent: 0, amount: 9_000_000, earlierGross: 0, earlierTax: 0 }), 0);
});

test('ordinary growth raises no flag', () => {
  const at = (hours) => new Date(Date.UTC(2027, 0, 1, hours));
  assert.deepEqual(signals([
    { views: 10_000, likes: 500, comments: 20, source: 'platform_api', taken_at: at(0) },
    { views: 40_000, likes: 1800, comments: 90, source: 'platform_api', taken_at: at(6) },
  ]), []);
  assert.deepEqual(signals([
    { views: 500_000, source: 'platform_api', taken_at: at(0) },
    { views: 400_000, source: 'platform_api', taken_at: at(1) },
  ]).map((s) => s.rule), ['views_removed']);
});
