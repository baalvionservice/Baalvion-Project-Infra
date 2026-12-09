'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const { place, DAY, ipHash, normaliseCode, DEFAULTS } = require('../service/researchGrowth');
const { accessInfo } = require('../controller/mediaResearchGrowthController');

const now = Date.parse('2026-12-02T10:00:00Z');

test('the first free days start now and last the whole period', () => {
    const s = place({ now, latestEnd: 0, days: 3, maxHorizonDays: 90 });
    assert.strictEqual(s.starts_at.getTime(), now);
    assert.strictEqual(s.ends_at.getTime(), now + 3 * DAY);
    assert.strictEqual(s.days, 3);
});

test('free days add up after the ones already held instead of overlapping', () => {
    const s = place({ now, latestEnd: now + 2 * DAY, days: 3, maxHorizonDays: 90 });
    assert.strictEqual(s.starts_at.getTime(), now + 2 * DAY);
    assert.strictEqual(s.ends_at.getTime(), now + 5 * DAY);
});

test('an old, already-finished grant does not push new days into the past', () => {
    const s = place({ now, latestEnd: now - 10 * DAY, days: 3, maxHorizonDays: 90 });
    assert.strictEqual(s.starts_at.getTime(), now);
});

test('free days are trimmed to the cap, and refused when nothing fits', () => {
    const trimmed = place({ now, latestEnd: now + 88 * DAY, days: 5, maxHorizonDays: 90 });
    assert.strictEqual(trimmed.days, 2);
    assert.strictEqual(trimmed.ends_at.getTime(), now + 90 * DAY);
    assert.strictEqual(place({ now, latestEnd: now + 90 * DAY, days: 3, maxHorizonDays: 90 }), null);
});

test('codes are matched without regard to case or spaces; a network is stored only as a hash', () => {
    assert.strictEqual(normaliseCode(' summer 25 '), 'SUMMER25');
    assert.notStrictEqual(ipHash('1.2.3.4'), '1.2.3.4');
    assert.strictEqual(ipHash('1.2.3.4'), ipHash('1.2.3.4'));
    assert.strictEqual(ipHash(undefined), null);
});

test('the plan page learns when free access ends, and warns in the last two days', () => {
    assert.strictEqual(accessInfo({ via: null }, now), null);
    const ends = new Date(now + DAY);
    const a = accessInfo({ via: 'trial', period_end: ends }, now);
    assert.strictEqual(a.source, 'trial');
    assert.strictEqual(a.remaining_ms, DAY);
    assert.strictEqual(a.expiring_soon, true);
    assert.strictEqual(accessInfo({ via: 'coupon', period_end: new Date(now + 10 * DAY) }, now).expiring_soon, false);
});

test('the defaults are the agreed ones: 3 trial days, 3 referral days', () => {
    assert.strictEqual(DEFAULTS.trial_days, 3);
    assert.strictEqual(DEFAULTS.referral_reward_days, 3);
});
