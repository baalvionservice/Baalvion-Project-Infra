'use strict';
const { pool, transaction } = require('../db');
const { estimate } = require('../domain/cost');
const { badRequest, conflict, notFound } = require('../utils/errors');

const RATE = `r.id, r.component, r.provider, r.label, r.currency, r.amount_per_minute::text AS "amountPerMinute",
    r.pulse_seconds AS "pulseSeconds", r.source, r.verified, r.created_at AS "createdAt", r.retired_at IS NOT NULL AS retired`;
const TIER = `t.id, t.name, t.price_per_minute::text AS "pricePerMinute", t.price_pulse_seconds AS "pricePulseSeconds",
    t.usd_inr::text AS "usdInr", t.created_at AS "createdAt", t.retired_at IS NOT NULL AS retired`;

const listRates = async () => (await pool.query(
    `SELECT ${RATE} FROM cost_rates r ORDER BY (r.retired_at IS NOT NULL), r.component, r.created_at DESC LIMIT 500`,
)).rows;

const addRate = async (actorId, rate) => (await pool.query(
    `INSERT INTO cost_rates AS r (component, provider, label, currency, amount_per_minute, pulse_seconds, source, verified, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING ${RATE}`,
    [rate.component, rate.provider, rate.label, rate.currency, rate.amountPerMinute, rate.pulseSeconds, rate.source,
        rate.verified ?? false, actorId],
)).rows[0];

async function retire(table, what, actorId, id) {
    const { rowCount } = await pool.query(
        `UPDATE ${table} SET retired_at = now(), retired_by = $2 WHERE id = $1 AND retired_at IS NULL`, [id, actorId],
    );
    if (rowCount) return { id, retired: true };
    const known = await pool.query(`SELECT 1 FROM ${table} WHERE id = $1`, [id]);
    if (!known.rowCount) throw notFound(what);
    throw conflict(`This ${what.toLowerCase()} is already retired.`);
}

const retireRate = (actorId, id) => retire('cost_rates', 'Rate', actorId, id);
const retireTier = (actorId, id) => retire('price_tiers', 'Tier', actorId, id);

const ratesOf = async (tierIds) => (await pool.query(
    `SELECT l.tier_id AS "tierId", ${RATE} FROM price_tier_rates l JOIN cost_rates r ON r.id = l.rate_id
     WHERE l.tier_id = ANY($1::uuid[]) ORDER BY r.component, r.provider`,
    [tierIds],
)).rows;

async function listTiers() {
    const tiers = (await pool.query(
        `SELECT ${TIER} FROM price_tiers t WHERE t.retired_at IS NULL ORDER BY t.price_per_minute, t.name LIMIT 100`,
    )).rows;
    const rates = await ratesOf(tiers.map((t) => t.id));
    return tiers.map((t) => ({ ...t, rateIds: rates.filter((r) => r.tierId === t.id).map((r) => r.id) }));
}

const addTier = (actorId, { name, pricePerMinute, pricePulseSeconds, usdInr = null, rateIds }) => transaction({}, async (client) => {
    const found = await client.query(
        'SELECT currency FROM cost_rates WHERE id = ANY($1::uuid[]) AND retired_at IS NULL', [rateIds],
    );
    if (found.rowCount !== new Set(rateIds).size) throw badRequest('Choose rates that exist and are not retired.');
    if (!usdInr && found.rows.some((r) => r.currency === 'USD')) throw badRequest('Give the rupee value of a dollar: a chosen rate is in dollars.');
    const { rows: [tier] } = await client.query(
        `INSERT INTO price_tiers AS t (name, price_per_minute, price_pulse_seconds, usd_inr, created_by)
         VALUES ($1, $2, $3, $4, $5) RETURNING ${TIER}`,
        [name, pricePerMinute, pricePulseSeconds, usdInr, actorId],
    );
    await client.query(
        'INSERT INTO price_tier_rates (tier_id, rate_id) SELECT DISTINCT $1::uuid, id FROM unnest($2::uuid[]) AS id', [tier.id, rateIds],
    );
    return { ...tier, rateIds: [...new Set(rateIds)] };
});

async function quote({ tierId, durationSeconds }) {
    const { rows: [tier] } = await pool.query(`SELECT ${TIER} FROM price_tiers t WHERE t.id = $1`, [tierId]);
    if (!tier) throw notFound('Tier');
    return { tier: { id: tier.id, name: tier.name, pricePerMinute: tier.pricePerMinute }, ...estimate({ tier, rates: await ratesOf([tierId]), durationSeconds }) };
}

module.exports = { listRates, addRate, retireRate, listTiers, addTier, retireTier, quote };
