'use strict';
/**
 * Charges customers for proxy bandwidth.
 *
 * Reads the gateway's usage reports from the `usage:events` Redis stream (its own consumer
 * group). Bandwidth is taken from a current subscription's included allowance first, then from the
 * rupee wallet. While it is healthy it keeps `meter:heartbeat` alive; the gateway carries no
 * traffic without that key, so a stopped or failing meter never means free bandwidth.
 *
 * One instance only: it uses a fixed consumer name so unfinished entries are retried after a restart.
 */
const db = require('../models');
const { getRedis } = require('./redisClient');
const { INR_PER_GB } = require('./creditService');
const { BYTES_PER_GB } = require('./pricing');
const logger = require('./logger');

const STREAM = process.env.USAGE_STREAM || 'usage:events';
const GROUP = 'wallet';
const CONSUMER = 'wallet-meter';
const HEARTBEAT_KEY = 'meter:heartbeat';
const HEARTBEAT_TTL_S = 15;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const byteCount = (v) => {
    const n = Number(v || 0);
    return Number.isSafeInteger(n) && n >= 0 ? n : null;
};

/** Turn a raw stream entry into a usage report, or null if it can never be charged. */
function parseEntry(id, fieldList) {
    const f = {};
    for (let i = 0; i + 1 < (fieldList || []).length; i += 2) f[fieldList[i]] = fieldList[i + 1];
    const bytesIn = byteCount(f.bytesIn);
    const bytesOut = byteCount(f.bytesOut);
    if (f.kind !== 'proxy.traffic' || !UUID.test(f.org || '') || bytesIn === null || bytesOut === null) return null;
    return {
        eventId: id,
        orgId: f.org,
        apiKeyId: UUID.test(f.apiKey || '') ? f.apiKey : null,
        provider: f.provider || null,
        bytesIn,
        bytesOut,
    };
}

/** Charge one report exactly once. Returns false if it had already been charged. */
async function charge(report) {
    const total = report.bytesIn + report.bytesOut;
    return db.sequelize.transaction(async (transaction) => {
        const q = async (sql, replacements) => {
            const [rows] = await db.sequelize.query(sql, { replacements, transaction });
            return rows || [];
        };
        const org = report.orgId;

        const inserted = await q(
            `INSERT INTO payg_usage_events (event_id, org_id, api_key_id, bytes_in, bytes_out, price_inr_per_gb, provider)
             VALUES (:eventId, :org, :apiKeyId, :bytesIn, :bytesOut, :price, :provider)
             ON CONFLICT (event_id) DO NOTHING RETURNING event_id`,
            { ...report, org, price: INR_PER_GB }
        );
        if (!inserted.length) return false;

        // The meter row doubles as the per-organization lock.
        await q(`INSERT INTO payg_meter (org_id) VALUES (:org) ON CONFLICT (org_id) DO NOTHING`, { org });
        await q(`SELECT 1 FROM payg_meter WHERE org_id = :org FOR UPDATE`, { org });

        const [sub] = await q(
            `SELECT GREATEST(o.bandwidth_limit_gb * ${BYTES_PER_GB}::numeric - COALESCE((
                        SELECT SUM(e.included_bytes) FROM payg_usage_events e
                         WHERE e.org_id = s.org_id AND e.created_at >= (s.current_period_start AT TIME ZONE 'UTC')), 0), 0) AS remaining
               FROM subscriptions s JOIN organizations o ON o.id = s.org_id
              WHERE s.org_id = :org AND s.status = 'active'
                AND s.current_period_end > (now() AT TIME ZONE 'UTC')
                AND COALESCE(s.plan_slug, '') <> 'pay-as-you-go'
              ORDER BY s.current_period_end DESC LIMIT 1`,
            { org }
        );
        const included = Math.min(total, Math.floor(Number(sub ? sub.remaining : 0)));
        const wallet = total - included;

        await q(
            `UPDATE payg_usage_events SET included_bytes = :included, wallet_bytes = :wallet WHERE event_id = :eventId`,
            { included, wallet, eventId: report.eventId }
        );
        if (!wallet) return true;

        // Debit whole paise; carry the rest so small connections are neither free nor rounded up.
        const [due] = await q(
            `WITH m AS (
                 SELECT unbilled_paise + :wallet::numeric * :price::numeric * 100 / ${BYTES_PER_GB}::numeric AS owed
                   FROM payg_meter WHERE org_id = :org
             ), u AS (
                 UPDATE payg_meter SET unbilled_paise = m.owed - floor(m.owed), updated_at = now()
                   FROM m WHERE org_id = :org
             )
             SELECT floor(owed)::text AS paise FROM m`,
            { org, wallet, price: INR_PER_GB }
        );
        if (Number(due.paise) > 0) {
            // One wallet line per organization per day keeps the billing history readable.
            const reason = `bandwidth-usage:${new Date().toISOString().slice(0, 10)}`;
            const updated = await q(
                `UPDATE credit_ledger SET amount = amount + :paise::numeric / 100
                  WHERE org_id = :org AND entry_type = 'debit' AND currency = 'INR' AND reason = :reason
                  RETURNING id`,
                { org, paise: due.paise, reason }
            );
            if (!updated.length) {
                await q(
                    `INSERT INTO credit_ledger (org_id, amount, reason, entry_type, currency, created_at)
                     VALUES (:org, :paise::numeric / 100, :reason, 'debit', 'INR', now())`,
                    { org, paise: due.paise, reason }
                );
            }
        }
        return true;
    });
}

async function processEntries(redis, entries) {
    for (const [id, fields] of entries) {
        const report = parseEntry(id, fields);
        if (report) await charge(report); // throws → stays pending, heartbeat lapses
        else logger.warn('[prepaid-meter] skipped unchargeable entry', id);
        await redis.xack(STREAM, GROUP, id);
    }
}

/** Read and charge one batch: unfinished entries first, then new ones. */
async function tick(redis, blockMs = 2000) {
    let res = await redis.xreadgroup('GROUP', GROUP, CONSUMER, 'COUNT', 100, 'STREAMS', STREAM, '0');
    if (!res || !res[0] || !res[0][1].length) {
        res = await redis.xreadgroup('GROUP', GROUP, CONSUMER, 'COUNT', 100, 'BLOCK', blockMs, 'STREAMS', STREAM, '>');
    }
    if (res && res[0]) await processEntries(redis, res[0][1]);
    await redis.set(HEARTBEAT_KEY, '1', 'EX', HEARTBEAT_TTL_S);
}

async function ensureGroup(redis) {
    try {
        await redis.xgroup('CREATE', STREAM, GROUP, '0', 'MKSTREAM');
    } catch (err) {
        if (!String(err.message).includes('BUSYGROUP')) throw err;
    }
}

let running = false;
let connection = null;

async function start() {
    if (running) return true;
    const shared = getRedis();
    if (!shared) {
        logger.error('[prepaid-meter] REDIS_URL not set — not started; the gateway will carry no traffic');
        return false;
    }
    running = true;
    connection = shared.duplicate(); // blocking reads need their own connection
    connection.on('error', (err) => logger.error('[prepaid-meter] redis:', err.message));
    (async () => {
        while (running) {
            try {
                await ensureGroup(connection); // recreated if Redis was wiped
                while (running) await tick(connection);
            } catch (err) {
                if (!running) break;
                logger.error('[prepaid-meter] charging failed, retrying:', err.message);
                await new Promise((r) => setTimeout(r, 2000));
            }
        }
    })();
    logger.info(`[prepaid-meter] charging ${STREAM} at INR ${INR_PER_GB}/GB`);
    return true;
}

function stop() {
    running = false;
    if (connection) connection.disconnect();
    connection = null;
}

module.exports = { start, stop, tick, ensureGroup, charge, parseEntry, STREAM, GROUP, HEARTBEAT_KEY };
