'use strict';
const { query, systemTransaction, currentWorkspace } = require('../db');
const { AppError } = require('../utils/errors');

const ALLOWANCE = { dataforseo: 'paid_daily', claude: 'ai_daily' };
const over = (message) => new AppError('DAILY_LIMIT', message, 429);

const take = async (db, table, keys, values, limit) => (await db.query(
    `INSERT INTO ${table} (${keys}, calls) SELECT ${values.map((_, i) => `$${i + 1}`).join(', ')}, 1 WHERE $${values.length + 1}::int > 0
     ON CONFLICT (${table === 'api_usage' ? 'day, provider' : 'workspace_id, day, provider'})
     DO UPDATE SET calls = ${table}.calls + 1 WHERE ${table}.calls < $${values.length + 1}`,
    [...values, limit],
)).rowCount;

/**
 * Takes one call from today's allowances before money is spent: the workspace's own and the
 * platform's. Either one refusing takes nothing. A call that then fails still counts.
 */
async function spend(provider, platformLimit) {
    const { id } = currentWorkspace();
    await systemTransaction(async (db) => {
        const { rows } = await db.query(`SELECT ${ALLOWANCE[provider]} AS own FROM workspaces WHERE id = $1`, [id]);
        const own = rows[0].own ?? platformLimit;
        if (!(await take(db, 'workspace_usage', 'workspace_id, provider', [id, provider], own))) {
            throw over(own ? `Today's limit of ${own} paid requests is used up. It resets tomorrow.` : 'Your plan does not include this lookup yet.');
        }
        if (!(await take(db, 'api_usage', 'provider', [provider], platformLimit))) {
            throw over(`Today's limit of ${platformLimit} paid requests is used up. It resets tomorrow.`);
        }
    });
}

/** Counted outside the audit rows, so removing a website does not give the allowance back. */
async function spendAudit() {
    const { id } = currentWorkspace();
    await systemTransaction(async (db) => {
        const { rows } = await db.query('SELECT audits_daily AS own FROM workspaces WHERE id = $1', [id]);
        const { own } = rows[0];
        if (own !== null && !(await take(db, 'workspace_usage', 'workspace_id, provider', [id, 'audit'], own))) {
            throw over(`Your plan includes ${own} audits a day. It resets tomorrow.`);
        }
    });
}

const today = async () => Object.fromEntries(
    (await query('SELECT provider, calls FROM workspace_usage WHERE day = current_date')).rows.map((r) => [r.provider, r.calls]),
);

module.exports = { spend, spendAudit, today };
