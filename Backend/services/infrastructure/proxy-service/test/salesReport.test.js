'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const { buildReport, readSettings } = require('../service/salesReport');

const fakeQuery = (metered) => {
    const seen = [];
    const query = async (sql) => {
        seen.push(sql);
        if (sql.includes('to_regclass')) return [{ present: metered }];
        if (sql.includes('new_users')) return [{ customers: '2', users: '3', new_users: '1' }];
        if (sql.includes('AS month_bytes')) return [{ bytes: String(2 * 1024 ** 3), month_bytes: '0', wallet_bytes: '0' }];
        if (sql.includes('AS count, COALESCE(SUM(amount)')) return [{ count: '0', total: '0', month: '0' }];
        if (sql.includes('FROM plans')) return [{ name: 'Starter', price: '49.00', bandwidth_limit: '200' }];
        return [];
    };
    return { query, seen };
};

test('an empty business reports zeros, not sample figures', async () => {
    const { query, seen } = fakeQuery(false);
    const report = await buildReport(query, readSettings({}));
    assert.strictEqual(report.topups.totalInr, 0);
    assert.deepStrictEqual(report.topups.recent, []);
    assert.deepStrictEqual(report.customers, []);
    assert.strictEqual(report.usage, null);
    assert.strictEqual(report.settings.chargingOn, false);
    assert.ok(!seen.some((sql) => sql.includes('FROM payg_usage_events')), 'must not query a table that is not there');
});

test('usage is reported once the metering table exists', async () => {
    const report = await buildReport(fakeQuery(true).query, readSettings({ PREPAID_METER_ENABLED: 'true', PAYG_INR_PER_GB: '220' }));
    assert.strictEqual(report.usage.totalGb, 2);
    assert.strictEqual(report.settings.inrPerGb, 220);
    assert.strictEqual(report.settings.chargingOn, true);
    assert.deepStrictEqual(report.plans, [{ name: 'Starter', priceUsd: 49, includedGb: 200 }]);
});

test('only settled top-ups count as money received', async () => {
    const { query, seen } = fakeQuery(false);
    await buildReport(query, readSettings({}));
    const money = seen.filter((sql) => sql.includes("entry_type = 'credit'") && !sql.includes('CASE WHEN'));
    assert.ok(money.length > 0);
    assert.ok(money.every((sql) => sql.includes("LIKE 'prepaid-topup:%'")));
});
