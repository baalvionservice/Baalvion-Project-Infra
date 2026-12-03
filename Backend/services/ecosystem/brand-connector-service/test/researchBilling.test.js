'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const c = require('../service/researchCatalog');
const DAY = 86_400_000;

const full = { saved: 1, tracked: 1, connect: 1, aiCredits: 1, freshPerHour: 1, riskChecks: 1, workspaces: 1, seats: 1, plannerItems: 1, businessDeals: 1 };

test('limits: every known limit is required, whole and not negative; unknown names are refused', () => {
    assert.deepStrictEqual(c.cleanLimits(full), { ok: true, limits: full });
    assert.strictEqual(c.cleanLimits({ ...full, saved: -1 }).ok, false);
    assert.strictEqual(c.cleanLimits({ ...full, saved: 1.5 }).ok, false);
    assert.strictEqual(c.cleanLimits({ ...full, saved: '5' }).ok, false);
    const { saved, ...missing } = full;
    assert.strictEqual(c.cleanLimits(missing).ok, false);
    assert.match(c.cleanLimits({ ...full, unlimited: 1 }).error, /unknown limit/);
    assert.strictEqual(c.cleanLimits(null).ok, false);
});

test('a limit of zero is allowed (it switches that feature off) but a huge one is not', () => {
    assert.strictEqual(c.cleanLimits({ ...full, aiCredits: 0 }).ok, true);
    assert.strictEqual(c.cleanLimits({ ...full, aiCredits: 99_999_999 }).ok, false);
});

test('plan changes are judged by plan rank, not by price', () => {
    assert.strictEqual(c.changeKind(2, 3), 'upgrade');
    assert.strictEqual(c.changeKind(3, 2), 'downgrade');
    assert.strictEqual(c.changeKind(2, 2), 'same');
});

test('an annual price is compared by what each month costs', () => {
    assert.strictEqual(c.monthly(1200, 'year'), 100);
    assert.strictEqual(c.monthly(100, 'month'), 100);
});

test('webhook events mean what the payment service says they mean', () => {
    for (const e of ['subscription.activated', 'subscription.charged', 'subscription.resumed']) assert.deepStrictEqual(c.reading(e), { status: 'active' });
    assert.deepStrictEqual(c.reading('subscription.pending'), { status: 'past_due' });
    for (const e of ['subscription.halted', 'subscription.cancelled', 'subscription.completed', 'subscription.expired']) assert.deepStrictEqual(c.reading(e), { status: 'ended' });
    for (const e of ['subscription.authenticated', 'payment.authorized', 'order.paid', '']) assert.strictEqual(c.reading(e), null);
});

test('access: an active plan lasts to its period end, a past-due one a few days longer, anything else not at all', () => {
    const end = Date.parse('2026-12-10T00:00:00Z');
    assert.strictEqual(c.accessUntil({ status: 'active', periodEnd: end, graceDays: 3 }), end);
    assert.strictEqual(c.accessUntil({ status: 'past_due', periodEnd: end, graceDays: 3 }), end + 3 * DAY);
    assert.strictEqual(c.accessUntil({ status: 'past_due', periodEnd: end, graceDays: 0 }), end);
    for (const status of ['pending', 'ended', 'whatever']) assert.strictEqual(c.accessUntil({ status, periodEnd: end, graceDays: 3 }), 0);
    assert.strictEqual(c.accessUntil({ status: 'active', periodEnd: null, graceDays: 3 }), Infinity, 'a plan staff set by hand has no end');
    assert.strictEqual(c.accessUntil({ status: 'past_due', periodEnd: null, graceDays: 3 }), 0);
});

test('currency codes are three capital letters', () => {
    for (const ok of ['INR', 'USD', 'EUR']) assert.ok(c.CURRENCY.test(ok));
    for (const bad of ['inr', 'US', 'USDT', '12A']) assert.ok(!c.CURRENCY.test(bad));
});

const f = require('../service/researchFeatures');
test('feature switches: each part of the account API belongs to one switch, and leaving or cancelling is never blocked', () => {
    assert.strictEqual(f.featureFor('POST', '/ai/titles'), 'ai');
    assert.strictEqual(f.featureFor('GET', '/risk/reports'), 'risk');
    assert.strictEqual(f.featureFor('POST', '/rights'), 'risk');
    assert.strictEqual(f.featureFor('GET', '/workspaces/3/content'), 'workspace');
    assert.strictEqual(f.featureFor('GET', '/planner/reminders'), 'workspace');
    assert.strictEqual(f.featureFor('POST', '/business/deals'), 'business');
    assert.strictEqual(f.featureFor('PUT', '/kit'), 'business');
    assert.strictEqual(f.featureFor('POST', '/channels/connect'), 'connect');
    assert.strictEqual(f.featureFor('POST', '/billing/checkout'), 'billing');
    assert.strictEqual(f.featureFor('POST', '/billing/change'), 'billing');
    assert.strictEqual(f.featureFor('GET', '/referrals/me?x=1'), 'referrals');
    assert.strictEqual(f.featureFor('POST', '/coupons/redeem'), 'coupons');
    for (const [m, p] of [['POST', '/billing/cancel'], ['GET', '/billing/history'], ['POST', '/channels/5/disconnect'], ['GET', '/export'], ['POST', '/erase'], ['GET', '/plan'], ['GET', '/saved'], ['GET', '/aipad']]) assert.strictEqual(f.featureFor(m, p), null, p);
});
