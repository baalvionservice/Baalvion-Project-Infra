'use strict';
// Operational records that are only useful for a while. Money, ledger and audit records are never
// touched here.
const db = require('../db/pool');

const RULES = [
    ['api_usage', 'created_at', Number(process.env.RETAIN_API_USAGE_DAYS || 90), ''],
    ['notifications', 'created_at', Number(process.env.RETAIN_NOTIFICATION_DAYS || 180), ''],
    ['webhook_deliveries', 'created_at', Number(process.env.RETAIN_WEBHOOK_DAYS || 30), "AND status <> 'pending'"],
    ['provider_checks', 'created_at', 90, ''],
    ['abuse_events', 'created_at', Number(process.env.RETAIN_ABUSE_EVENT_DAYS || 180), ''],
    ['signup_signals', 'created_at', 30, ''],
    ['abuse_flags', 'created_at', 365, "AND status <> 'open'"],
];

async function purge() {
    let removed = 0;
    for (const [table, column, days, extra] of RULES) {
        const { rowCount } = await db.query(`DELETE FROM ${table} WHERE ${column} < now() - make_interval(days => $1) ${extra}`, [days]);
        removed += rowCount;
    }
    return removed;
}

module.exports = { purge };
