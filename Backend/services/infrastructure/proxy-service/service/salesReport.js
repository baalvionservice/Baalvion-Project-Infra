'use strict';
/**
 * Platform-admin sales report. Every figure is read from the database; nothing is
 * sampled or filled in. Wallet top-ups are counted only when a settled payment
 * created them (reason "prepaid-topup:<payment id>"), so manual credit grants do
 * not appear as money received.
 */

const GB = 1024 ** 3;

const positive = (value, fallback) => (Number(value) > 0 ? Number(value) : fallback);
const num = (value) => Number(value) || 0;
const iso = (value) => (value ? new Date(value).toISOString() : null);

const readSettings = (env = process.env) => ({
    inrPerGb: positive(env.PAYG_INR_PER_GB, 270),
    supplierUsdPerGb: positive(env.SUPPLIER_USD_PER_GB, 1),
    inrPerUsd: positive(env.INR_PER_USD, 90),
    gstPercent: 18,
    feePercent: 2.5,
    foreignFeePercent: 4,
    chargingOn: env.PREPAID_METER_ENABLED === 'true',
});

const PAID_TOPUP = `entry_type = 'credit' AND currency = 'INR' AND reason LIKE 'prepaid-topup:%'`;
const MONTH_START = `date_trunc('month', now())`;

/** @param query async (sql) => rows */
const buildReport = async (query, settings) => {
    const [topups] = await query(
        `SELECT COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total,
                COALESCE(SUM(amount) FILTER (WHERE created_at >= ${MONTH_START}), 0) AS month
           FROM credit_ledger WHERE ${PAID_TOPUP}`);
    const recent = await query(
        `SELECT c.created_at, c.amount, o.name AS org_name
           FROM credit_ledger c LEFT JOIN organizations o ON o.id = c.org_id
          WHERE c.entry_type = 'credit' AND c.currency = 'INR' AND c.reason LIKE 'prepaid-topup:%'
          ORDER BY c.created_at DESC LIMIT 20`);
    const invoices = await query(
        `SELECT UPPER(currency) AS currency, COUNT(*) AS count, COALESCE(SUM(total), 0) AS total
           FROM invoices WHERE status = 'paid' AND total > 0 GROUP BY 1 ORDER BY 1`);

    const [table] = await query(`SELECT to_regclass('public.payg_usage_events') IS NOT NULL AS present`);
    const metered = Boolean(table && table.present);

    let usage = null;
    if (metered) {
        const [u] = await query(
            `SELECT COALESCE(SUM(bytes_in + bytes_out), 0) AS bytes,
                    COALESCE(SUM(bytes_in + bytes_out) FILTER (WHERE created_at >= ${MONTH_START}), 0) AS month_bytes,
                    COALESCE(SUM(wallet_bytes), 0) AS wallet_bytes
               FROM payg_usage_events`);
        usage = { totalGb: num(u.bytes) / GB, monthGb: num(u.month_bytes) / GB, walletGb: num(u.wallet_bytes) / GB };
    }

    const [counts] = await query(
        `SELECT (SELECT COUNT(*) FROM organizations) AS customers,
                (SELECT COUNT(*) FROM users) AS users,
                (SELECT COUNT(*) FROM users WHERE created_at >= ${MONTH_START}) AS new_users`);

    const usedColumn = metered
        ? `(SELECT COALESCE(SUM(p.bytes_in + p.bytes_out), 0) FROM payg_usage_events p WHERE p.org_id = o.id)`
        : '0';
    const customers = await query(
        `SELECT o.id, o.name, o.plan_slug, o.created_at,
                (SELECT u.email FROM users u WHERE u.org_id = o.id ORDER BY u.id LIMIT 1) AS email,
                (SELECT COALESCE(SUM(c.amount), 0) FROM credit_ledger c
                  WHERE c.org_id = o.id AND c.entry_type = 'credit' AND c.currency = 'INR'
                    AND c.reason LIKE 'prepaid-topup:%') AS paid_inr,
                (SELECT COALESCE(SUM(CASE WHEN c.entry_type = 'credit' THEN c.amount ELSE -c.amount END), 0)
                   FROM credit_ledger c WHERE c.org_id = o.id AND c.currency = 'INR' AND c.expired = false) AS balance_inr,
                ${usedColumn} AS used_bytes
           FROM organizations o ORDER BY o.created_at DESC LIMIT 200`);

    const plans = await query(`SELECT name, price, bandwidth_limit FROM plans WHERE price > 0 ORDER BY price`);

    return {
        settings,
        topups: {
            count: num(topups && topups.count),
            totalInr: num(topups && topups.total),
            monthInr: num(topups && topups.month),
            recent: recent.map((r) => ({ at: iso(r.created_at), amountInr: num(r.amount), customer: r.org_name || '—' })),
        },
        planPayments: invoices.map((r) => ({ currency: r.currency, count: num(r.count), total: num(r.total) })),
        usage,
        counts: { customers: num(counts.customers), users: num(counts.users), newUsersThisMonth: num(counts.new_users) },
        customers: customers.map((c) => ({
            id: c.id,
            name: c.name,
            email: c.email || null,
            plan: c.plan_slug || null,
            joinedAt: iso(c.created_at),
            paidInr: num(c.paid_inr),
            balanceInr: num(c.balance_inr),
            usedGb: num(c.used_bytes) / GB,
        })),
        plans: plans.map((p) => ({ name: p.name, priceUsd: num(p.price), includedGb: num(p.bandwidth_limit) })),
    };
};

const getSalesReport = async () => {
    const db = require('../models');
    return db.sequelize.transaction(async (transaction) => {
        // Platform-wide report: opt in to the cross-tenant read, for this transaction only.
        await db.sequelize.query(`SELECT set_config('app.tenant_bypass', 'on', true)`, { transaction });
        const query = async (sql) => (await db.sequelize.query(sql, { transaction }))[0];
        return buildReport(query, readSettings());
    });
};

module.exports = { buildReport, readSettings, getSalesReport };
