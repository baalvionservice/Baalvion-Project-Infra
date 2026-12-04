'use strict';
const { pool } = require('../db');
const { conflict, notFound } = require('../utils/errors');
const salesLog = require('./salesLog');

const PLAN = `id, name, currency, price::text AS price, billing, minutes_per_year AS "minutesPerYear",
    extra_minute_price::text AS "extraMinutePrice", created_at AS "createdAt", retired_at IS NOT NULL AS retired`;

const list = async () => (await pool.query(
    `SELECT ${PLAN} FROM plans ORDER BY (retired_at IS NOT NULL), billing DESC, plans.price, name LIMIT 200`,
)).rows;

async function add(actorId, plan) {
    const { rows: [made] } = await pool.query(
        `INSERT INTO plans (name, currency, price, billing, minutes_per_year, extra_minute_price, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${PLAN}`,
        [plan.name, plan.currency, plan.price, plan.billing, plan.minutesPerYear, plan.extraMinutePrice ?? null, actorId],
    );
    await salesLog.record(pool, actorId, 'plan.added', made.id, { price: made.price, currency: made.currency });
    return made;
}

/** Businesses already on a retired plan keep their terms. */
async function retire(actorId, id) {
    const { rowCount } = await pool.query(
        'UPDATE plans SET retired_at = now(), retired_by = $2 WHERE id = $1 AND retired_at IS NULL', [id, actorId],
    );
    if (!rowCount) {
        if (!(await pool.query('SELECT 1 FROM plans WHERE id = $1', [id])).rowCount) throw notFound('Plan');
        throw conflict('This plan is already retired.');
    }
    await salesLog.record(pool, actorId, 'plan.retired', id);
    return { id, retired: true };
}

module.exports = { list, add, retire };
