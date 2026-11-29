'use strict';
const db = require('../db/pool');
const config = require('../config/appConfig');
const registry = require('../registry/models');
const catalog = require('../registry/catalog');
const providers = require('../providers');
const razorpay = require('../billing/razorpay');
const settings = require('./settings');
const wallet = require('./wallet');
const storage = require('./storage');
const audit = require('./audit');
const { notFound, badRequest, conflict } = require('../utils/errors');

async function overview() {
    const [{ rows: [u] }, { rows: [j] }, { rows: [rev] }, { rows: [cost] }, { rows: [subs] }] = await Promise.all([
        db.query(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS new_7d FROM users`),
        db.query(`SELECT COUNT(*) FILTER (WHERE created_at > now() - interval '24 hours')::int AS last_24h,
                         COUNT(*) FILTER (WHERE status IN ('queued','submitted','running'))::int AS active,
                         COUNT(*) FILTER (WHERE status = 'failed' AND created_at > now() - interval '24 hours')::int AS failed_24h
                  FROM generation_jobs`),
        db.query(`SELECT COALESCE(SUM(amount_minor - refunded_minor) FILTER (WHERE created_at > now() - interval '30 days'), 0)::bigint AS net_30d,
                         COALESCE(SUM(amount_minor - refunded_minor), 0)::bigint AS net_all
                  FROM payments WHERE status IN ('captured', 'partially_refunded', 'refunded') AND currency = 'INR'`),
        db.query(`SELECT COALESCE(SUM(actual_cost_usd_micros) FILTER (WHERE completed_at > now() - interval '30 days'), 0)::bigint AS usd_micros_30d
                  FROM generation_jobs WHERE status = 'succeeded'`),
        db.query(`SELECT COUNT(*) FILTER (WHERE status = 'active')::int AS active FROM subscriptions`),
    ]);
    return {
        users: { total: u.total, new7d: u.new_7d },
        jobs: { last24h: j.last_24h, active: j.active, failed24h: j.failed_24h },
        revenue: { currency: 'INR', net30dMinor: rev.net_30d, netAllMinor: rev.net_all },
        providerCost: { usdMicros30d: cost.usd_micros_30d },
        subscriptions: { active: subs.active },
    };
}

async function revenueSeries(days = 30) {
    const { rows } = await db.query(
        `SELECT date_trunc('day', created_at) AS day, purpose, SUM(amount_minor)::bigint AS gross, SUM(refunded_minor)::bigint AS refunded, COUNT(*)::int AS count
         FROM payments WHERE status IN ('captured', 'partially_refunded', 'refunded') AND currency = 'INR'
           AND created_at > now() - make_interval(days => $1)
         GROUP BY 1, 2 ORDER BY 1`,
        [days],
    );
    return rows.map((r) => ({ day: r.day, purpose: r.purpose, grossMinor: r.gross, refundedMinor: r.refunded, count: r.count }));
}

async function providerCosts(days = 30) {
    const { rows } = await db.query(
        `SELECT model_id, provider, COUNT(*)::int AS jobs, SUM(actual_cost_usd_micros)::bigint AS usd_micros, SUM(charged_credits)::bigint AS credits,
                SUM(provider_billed_usd_micros)::bigint AS billed_usd_micros, COUNT(provider_billed_at)::int AS billed_jobs
         FROM generation_jobs WHERE status = 'succeeded' AND completed_at > now() - make_interval(days => $1)
         GROUP BY 1, 2 ORDER BY usd_micros DESC NULLS LAST`,
        [days],
    );
    const basis = await settings.get('credit_cost_basis_usd_micros');
    return { basisUsdMicrosPerCredit: basis, rows: rows.map((r) => ({ modelId: r.model_id, provider: r.provider, jobs: r.jobs, usdMicros: r.usd_micros, credits: r.credits, billedUsdMicros: r.billed_usd_micros, billedJobs: r.billed_jobs })) };
}

async function listUsers({ q, limit = 50, offset = 0 }) {
    const args = [limit, offset];
    let where = '';
    if (q) {
        args.push(q);
        where = `WHERE u.platform_subject = $3 OR u.id::text = $3 OR u.display_name ILIKE '%' || $3 || '%'`;
    }
    const { rows } = await db.query(
        `SELECT u.id, u.platform_subject, u.display_name, u.status, u.created_at,
            (SELECT COALESCE(SUM(remaining), 0) FROM credit_buckets b WHERE b.user_id = u.id AND b.remaining > 0 AND (b.expires_at IS NULL OR b.expires_at > now()))::bigint AS credits,
            (SELECT COUNT(*) FROM generation_jobs j WHERE j.user_id = u.id)::int AS jobs,
            (SELECT plan_code FROM subscriptions s WHERE s.user_id = u.id AND s.status = 'active' LIMIT 1) AS plan
         FROM users u ${where} ORDER BY u.created_at DESC LIMIT $1 OFFSET $2`,
        args,
    );
    return rows.map((r) => ({ id: r.id, subject: r.platform_subject, displayName: r.display_name, status: r.status, createdAt: r.created_at, credits: r.credits, jobs: r.jobs, plan: r.plan || 'free' }));
}

async function userDetail(userId) {
    const { rows: [u] } = await db.query('SELECT * FROM users WHERE id = $1', [userId]);
    if (!u) throw notFound('User not found.');
    const [w, { rows: jobs }, { rows: payments }, { rows: ledger }] = await Promise.all([
        wallet.summary(db, userId),
        db.query('SELECT id, model_id, status, estimated_credits, charged_credits, error_code, created_at FROM generation_jobs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 25', [userId]),
        db.query('SELECT id, purpose, reference, amount_minor, currency, status, refunded_minor, credits_granted, created_at FROM payments WHERE user_id = $1 ORDER BY created_at DESC LIMIT 25', [userId]),
        db.query('SELECT id, entry_type, amount, balance_after, reason, created_at FROM credit_ledger WHERE user_id = $1 ORDER BY id DESC LIMIT 25', [userId]),
    ]);
    return { user: { id: u.id, subject: u.platform_subject, displayName: u.display_name, status: u.status, createdAt: u.created_at }, wallet: w, jobs, payments, ledger };
}

async function setUserStatus(actorId, userId, status, reason) {
    if (actorId === userId) throw badRequest('You cannot change your own status.');
    const { rowCount } = await db.query('UPDATE users SET status = $2, updated_at = now() WHERE id = $1', [userId, status]);
    if (!rowCount) throw notFound('User not found.');
    await audit.log(db, { actorId, action: 'user.status', targetType: 'user', targetId: userId, details: { status, reason } });
}

async function adjustCredits(actorId, userId, { delta, reason, idempotencyKey, validDays }) {
    return db.tx(async (c) => {
        let r;
        if (delta > 0 && validDays) {
            r = await wallet.grant(c, {
                userId, credits: delta, source: 'promotional', expiresAt: new Date(Date.now() + validDays * 86_400_000),
                originRef: `admin:${idempotencyKey}`, reason, actorId,
            });
            if (r.duplicate) throw conflict('This grant was already applied.');
        } else {
            r = await wallet.adjust(c, { userId, delta, reason, actorId, idempotencyKey });
            if (r.duplicate) throw conflict('This adjustment was already applied.');
        }
        await audit.log(c, { actorId, action: 'credits.adjust', targetType: 'user', targetId: userId, details: { delta, reason, validDays: validDays || null } });
        return { balance: await wallet.available(c, userId) };
    });
}

async function listJobs({ status, modelId, limit = 50 }) {
    const { rows } = await db.query(
        `SELECT id, user_id, api_key_id, model_id, status, estimated_credits, charged_credits, actual_cost_usd_micros, error_code, error_message,
                attempts, created_at, submitted_at, completed_at
         FROM generation_jobs WHERE ($1::text IS NULL OR status = $1) AND ($2::text IS NULL OR model_id = $2)
         ORDER BY created_at DESC LIMIT $3`,
        [status || null, modelId || null, limit],
    );
    return rows;
}

async function queueHealth() {
    const { rows } = await db.query(
        `SELECT status, COUNT(*)::int AS n, MIN(created_at) AS oldest FROM generation_jobs
         WHERE status IN ('queued', 'submitted', 'running') GROUP BY status`,
    );
    return rows;
}

async function models() {
    const list = await catalog.list({ includeDisabled: true });
    const { rows } = await db.query('SELECT model_id, enabled, credits_override, updated_at FROM model_settings');
    const ov = new Map(rows.map((r) => [r.model_id, r]));
    return list.map((m) => {
        const def = registry.get(m.id);
        return {
            ...m,
            provider: def.provider,
            endpoint: def.endpoint,
            providerPricing: def.pricing,
            licenceNote: def.licenceNote,
            override: ov.get(m.id) || null,
        };
    });
}

async function updateModel(actorId, modelId, { enabled, creditsOverride }) {
    if (!registry.get(modelId)) throw notFound('Unknown model.');
    await db.query(
        `INSERT INTO model_settings (model_id, enabled, credits_override, updated_by, updated_at) VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (model_id) DO UPDATE SET enabled = EXCLUDED.enabled, credits_override = EXCLUDED.credits_override, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [modelId, enabled ?? null, creditsOverride ?? null, actorId],
    );
    await audit.log(db, { actorId, action: 'model.update', targetType: 'model', targetId: modelId, details: { enabled, creditsOverride } });
}

async function providerStatus() {
    const { rows } = await db.query('SELECT provider, enabled, max_inflight FROM provider_settings');
    const byName = new Map(rows.map((r) => [r.provider, r]));
    return providers.names().map((name) => ({
        provider: name,
        configured: providers.isConfigured(name),
        enabled: byName.get(name)?.enabled ?? true,
        maxInflight: byName.get(name)?.max_inflight ?? 20,
        webhooks: name === 'fal' ? Boolean(config.fal.webhookBase) : false,
    }));
}

async function updateProvider(actorId, provider, { enabled, maxInflight }) {
    if (!providers.names().includes(provider)) throw notFound('Unknown provider.');
    await db.query(
        `INSERT INTO provider_settings (provider, enabled, max_inflight, updated_by, updated_at) VALUES ($1, COALESCE($2, true), COALESCE($3, 20), $4, now())
         ON CONFLICT (provider) DO UPDATE SET enabled = COALESCE($2, provider_settings.enabled), max_inflight = COALESCE($3, provider_settings.max_inflight),
            updated_by = $4, updated_at = now()`,
        [provider, enabled ?? null, maxInflight ?? null, actorId],
    );
    await audit.log(db, { actorId, action: 'provider.update', targetType: 'provider', targetId: provider, details: { enabled, maxInflight } });
}

async function updateSettings(actorId, patch) {
    await db.tx(async (c) => {
        for (const [k, v] of Object.entries(patch)) await settings.set(c, k, v, actorId);
        await audit.log(c, { actorId, action: 'settings.update', details: patch });
    });
    settings.invalidate();
    return settings.all();
}

async function plans() {
    const [{ rows: p }, { rows: k }] = await Promise.all([
        db.query('SELECT * FROM plans ORDER BY sort_order'),
        db.query('SELECT * FROM credit_packs ORDER BY sort_order'),
    ]);
    return { plans: p, packs: k };
}

async function updatePlan(actorId, code, patch) {
    const cols = { name: 'name', priceMinor: 'price_minor', monthlyCredits: 'monthly_credits', razorpayPlanId: 'razorpay_plan_id', active: 'active', features: 'features' };
    const sets = [];
    const args = [code];
    for (const [k, col] of Object.entries(cols)) {
        if (patch[k] === undefined) continue;
        args.push(k === 'features' ? JSON.stringify(patch[k]) : patch[k]);
        sets.push(`${col} = $${args.length}`);
    }
    if (!sets.length) return;
    const { rowCount } = await db.query(`UPDATE plans SET ${sets.join(', ')}, updated_at = now() WHERE code = $1`, args);
    if (!rowCount) throw notFound('Unknown plan.');
    await audit.log(db, { actorId, action: 'plan.update', targetType: 'plan', targetId: code, details: patch });
}

async function updatePack(actorId, code, patch) {
    const cols = { name: 'name', credits: 'credits', priceMinor: 'price_minor', validDays: 'valid_days', active: 'active' };
    const sets = [];
    const args = [code];
    for (const [k, col] of Object.entries(cols)) {
        if (patch[k] === undefined) continue;
        args.push(patch[k]);
        sets.push(`${col} = $${args.length}`);
    }
    if (!sets.length) return;
    const { rowCount } = await db.query(`UPDATE credit_packs SET ${sets.join(', ')}, updated_at = now() WHERE code = $1`, args);
    if (!rowCount) throw notFound('Unknown pack.');
    await audit.log(db, { actorId, action: 'pack.update', targetType: 'pack', targetId: code, details: patch });
}

async function listPayments({ status, limit = 50 }) {
    const { rows } = await db.query(
        `SELECT id, user_id, provider, purpose, reference, provider_order_id, provider_payment_id, amount_minor, currency, status, refunded_minor, credits_granted, failure_reason, created_at
         FROM payments WHERE ($1::text IS NULL OR status = $1) ORDER BY created_at DESC LIMIT $2`,
        [status || null, limit],
    );
    return rows;
}

async function listSubscriptions({ status, limit = 100 }) {
    const { rows } = await db.query(
        `SELECT id, user_id, plan_code, provider_subscription_id, status, current_period_start, current_period_end, cancel_at_period_end, created_at
         FROM subscriptions WHERE ($1::text IS NULL OR status = $1) ORDER BY created_at DESC LIMIT $2`,
        [status || null, limit],
    );
    return rows;
}

async function listCoupons() {
    const { rows } = await db.query('SELECT * FROM coupons ORDER BY created_at DESC');
    return rows;
}

async function createCoupon(actorId, c) {
    try {
        await db.query(
            'INSERT INTO coupons (code, credits, valid_days, max_redemptions, expires_at, created_by) VALUES ($1, $2, $3, $4, $5, $6)',
            [c.code.toUpperCase(), c.credits, c.validDays || null, c.maxRedemptions || null, c.expiresAt || null, actorId],
        );
    } catch (err) {
        if (err.code === '23505') throw conflict('A coupon with that code already exists.');
        throw err;
    }
    await audit.log(db, { actorId, action: 'coupon.create', targetType: 'coupon', targetId: c.code.toUpperCase(), details: c });
}

async function setCouponActive(actorId, code, active) {
    const { rowCount } = await db.query('UPDATE coupons SET active = $2 WHERE code = $1', [code, active]);
    if (!rowCount) throw notFound('Unknown coupon.');
    await audit.log(db, { actorId, action: active ? 'coupon.enable' : 'coupon.disable', targetType: 'coupon', targetId: code });
}

// Most recent outputs across all users, for review. Removal hides the file from its owner too.
async function recentOutputs({ kind, limit = 60 }) {
    const { rows } = await db.query(
        `SELECT o.id, o.user_id, o.job_id, o.kind, o.storage_key, o.content_type, o.text_content, o.created_at, j.model_id, j.input->'params'->>'prompt' AS prompt
         FROM generation_outputs o JOIN generation_jobs j ON j.id = o.job_id
         WHERE o.deleted_at IS NULL AND ($1::text IS NULL OR o.kind = $1) ORDER BY o.created_at DESC LIMIT $2`,
        [kind || null, limit],
    );
    return Promise.all(rows.map(async (r) => ({
        id: r.id, userId: r.user_id, jobId: r.job_id, kind: r.kind, contentType: r.content_type, text: r.text_content, modelId: r.model_id,
        prompt: r.prompt, createdAt: r.created_at, url: r.storage_key ? await storage.signedUrl(r.storage_key, { ttlSec: 600 }) : null,
    })));
}

async function removeOutput(actorId, outputId, reason) {
    const { rowCount } = await db.query('UPDATE generation_outputs SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL', [outputId]);
    if (!rowCount) throw notFound('Output not found.');
    await audit.log(db, { actorId, action: 'moderation.remove_output', targetType: 'output', targetId: outputId, details: { reason } });
}

async function auditLog({ limit = 100, before }) {
    const { rows } = await db.query(
        'SELECT id, actor_user_id, action, target_type, target_id, details, created_at FROM audit_logs WHERE ($1::bigint IS NULL OR id < $1) ORDER BY id DESC LIMIT $2',
        [before || null, limit],
    );
    return rows;
}

async function systemHealth() {
    let dbOk = true;
    try { await db.query('SELECT 1'); } catch { dbOk = false; }
    const queue = dbOk ? await queueHealth() : [];
    const { rows: [webhooks] } = dbOk
        ? await db.query("SELECT COUNT(*) FILTER (WHERE error IS NOT NULL AND processed_at IS NULL)::int AS failing FROM webhook_events")
        : { rows: [{ failing: null }] };
    const spine = dbOk ? await require('./paymentSpine').pendingCount() : null;
    const providerBilling = require('./providerBilling');
    const [falBalance, accountBlocked] = dbOk ? await Promise.all([providerBilling.balance(), providerBilling.blockedRecently()]) : [null, null];
    return {
        database: dbOk,
        paymentSpine: { enabled: require('./paymentSpine').isEnabled(), ...(spine || {}) },
        falBalance,
        accountBlocked,
        storage: storage.driver,
        providers: providers.names().map((n) => ({ name: n, configured: providers.isConfigured(n) })),
        payments: { razorpay: razorpay.isConfigured(), webhooks: razorpay.webhooksConfigured() },
        falWebhooks: Boolean(config.fal.webhookBase),
        queue,
        failingPaymentWebhooks: webhooks.failing,
    };
}

async function jobDetail(jobId) {
    const { rows: [j] } = await db.query('SELECT * FROM generation_jobs WHERE id = $1', [jobId]);
    if (!j) throw notFound('Generation not found.');
    const [{ rows: outputs }, { rows: ledger }, { rows: deliveries }] = await Promise.all([
        db.query('SELECT id, kind, content_type, bytes, width, height, storage_key, deleted_at, created_at FROM generation_outputs WHERE job_id = $1 ORDER BY position', [jobId]),
        j.reservation_id
            ? db.query('SELECT entry_type, amount, balance_after, reason, created_at FROM credit_ledger WHERE reservation_id = $1 ORDER BY id', [j.reservation_id])
            : { rows: [] },
        db.query('SELECT event, status, attempts, last_status, last_error, created_at FROM webhook_deliveries WHERE job_id = $1', [jobId]),
    ]);
    return {
        job: {
            id: j.id, userId: j.user_id, apiKeyId: j.api_key_id, modelId: j.model_id, provider: j.provider, providerModelId: j.provider_model_id,
            providerRequestId: j.provider_request_id, status: j.status, input: j.input, attempts: j.attempts,
            estimatedCredits: j.estimated_credits, chargedCredits: j.charged_credits,
            estimatedCostUsdMicros: j.estimated_cost_usd_micros, actualCostUsdMicros: j.actual_cost_usd_micros,
            errorCode: j.error_code, errorMessage: j.error_message,
            createdAt: j.created_at, submittedAt: j.submitted_at, completedAt: j.completed_at, updatedAt: j.updated_at,
        },
        outputs: await Promise.all(outputs.map(async (o) => ({
            id: o.id, kind: o.kind, contentType: o.content_type, bytes: o.bytes, width: o.width, height: o.height, deletedAt: o.deleted_at,
            url: o.storage_key && !o.deleted_at ? await storage.signedUrl(o.storage_key, { ttlSec: 600 }) : null,
        }))),
        ledger,
        webhookDeliveries: deliveries,
    };
}

// One row per day for the last `days` days, zero-filled so a chart has no holes.
async function usageSeries(days = 30) {
    const { rows } = await db.query(
        `WITH d AS (SELECT generate_series(date_trunc('day', now()) - make_interval(days => $1 - 1), date_trunc('day', now()), interval '1 day') AS day)
         SELECT d.day,
                COUNT(j.id)::int AS jobs,
                COUNT(j.id) FILTER (WHERE j.status = 'succeeded')::int AS succeeded,
                COUNT(j.id) FILTER (WHERE j.status = 'failed')::int AS failed,
                COALESCE(SUM(j.charged_credits), 0)::bigint AS credits,
                COALESCE(SUM(j.actual_cost_usd_micros), 0)::bigint AS cost_usd_micros,
                (SELECT COALESCE(SUM(p.amount_minor - p.refunded_minor), 0) FROM payments p
                  WHERE p.status IN ('captured','partially_refunded','refunded') AND p.currency = 'INR'
                    AND date_trunc('day', p.created_at) = d.day)::bigint AS revenue_minor
         FROM d LEFT JOIN generation_jobs j ON date_trunc('day', j.created_at) = d.day
         GROUP BY d.day ORDER BY d.day`,
        [days],
    );
    return rows.map((r) => ({ day: r.day, jobs: r.jobs, succeeded: r.succeeded, failed: r.failed, credits: r.credits, costUsdMicros: r.cost_usd_micros, revenueMinor: r.revenue_minor }));
}

const EXPORTS = {
    payments: {
        sql: `SELECT id, user_id, purpose, reference, provider, provider_order_id, provider_payment_id, amount_minor, refunded_minor, currency,
                     status, credits_granted, receipt_number, created_at FROM payments
              WHERE created_at >= $1 AND created_at < $2 AND status <> 'created' ORDER BY created_at`,
        columns: ['id', 'user_id', 'purpose', 'reference', 'provider', 'provider_order_id', 'provider_payment_id', 'amount_minor', 'refunded_minor', 'currency', 'status', 'credits_granted', 'receipt_number', 'created_at'],
    },
    jobs: {
        sql: `SELECT id, user_id, api_key_id, model_id, status, estimated_credits, charged_credits, actual_cost_usd_micros, error_code,
                     created_at, completed_at FROM generation_jobs WHERE created_at >= $1 AND created_at < $2 ORDER BY created_at`,
        columns: ['id', 'user_id', 'api_key_id', 'model_id', 'status', 'estimated_credits', 'charged_credits', 'actual_cost_usd_micros', 'error_code', 'created_at', 'completed_at'],
    },
    users: {
        sql: `SELECT u.id, u.status, u.created_at, u.erased_at,
                     (SELECT plan_code FROM subscriptions s WHERE s.user_id = u.id AND s.status = 'active' LIMIT 1) AS plan,
                     (SELECT COUNT(*) FROM generation_jobs j WHERE j.user_id = u.id)::int AS generations
              FROM users u WHERE u.created_at >= $1 AND u.created_at < $2 ORDER BY u.created_at`,
        columns: ['id', 'status', 'plan', 'generations', 'created_at', 'erased_at'],
    },
};

async function exportCsv(kind, from, to, actorId) {
    const spec = EXPORTS[kind];
    if (!spec) throw notFound('Unknown export.');
    const { rows } = await db.query(spec.sql, [from, to]);
    await audit.log(db, { actorId, action: 'export.csv', targetType: 'export', targetId: kind, details: { from, to, rows: rows.length } });
    return require('../utils/csv').toCsv(spec.columns.map((c) => ({ key: c, label: c })), rows);
}

module.exports = {
    jobDetail, usageSeries, exportCsv,
    overview, revenueSeries, providerCosts, listUsers, userDetail, setUserStatus, adjustCredits, listJobs, queueHealth,
    models, updateModel, providerStatus, updateProvider, updateSettings, plans, updatePlan, updatePack, listPayments, listSubscriptions,
    listCoupons, createCoupon, setCouponActive, recentOutputs, removeOutput, auditLog, systemHealth,
};
