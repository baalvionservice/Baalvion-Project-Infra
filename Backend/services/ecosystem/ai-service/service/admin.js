'use strict';
const db = require('../db/pool');
const config = require('../config/appConfig');
const catalog = require('../registry/catalog');
const store = require('../registry/store');
const providerStore = require('./providers');
const razorpay = require('../billing/razorpay');
const settings = require('./settings');
const wallet = require('./wallet');
const storage = require('./storage');
const audit = require('./audit');
const { notFound, badRequest, conflict, forbidden } = require('../utils/errors');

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
    // Staff test runs exist for testing; nobody tops up their own wallet.
    if (actorId === userId && delta > 0) throw forbidden('You cannot add credits to your own account. Ask a colleague.');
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

// ---- model registry ---------------------------------------------------------------------

async function models() {
    store.invalidate();
    const [all, basis] = await Promise.all([store.all(), settings.get('credit_cost_basis_usd_micros')]);
    const { rows: stats } = await db.query(
        `SELECT model_id, COUNT(*) FILTER (WHERE status = 'succeeded')::int AS succeeded, COUNT(*) FILTER (WHERE status = 'failed')::int AS failed
         FROM generation_jobs WHERE created_at > now() - interval '30 days' GROUP BY model_id`,
    );
    const out = [];
    for (const m of all.values()) {
        const described = await catalog.describe(m, 'app', basis);
        const s = stats.find((x) => x.model_id === m.id);
        out.push({
            ...described,
            providerModelId: m.providerModelId, inputMap: m.inputMap, outputMap: m.outputMap, constraints: m.constraints, providerPricing: m.pricing,
            licenceNote: m.licenceNote, qualityScore: m.qualityScore ?? null, qualitySource: m.qualitySource || null, docUrl: m.docUrl, creditsOverride: m.creditsOverride, sort: m.sort, verifiedAt: m.verifiedAt,
            availableOnApi: (await catalog.unavailableReason(m, 'api')) === null, rawParams: m.params,
            stats30d: { succeeded: s?.succeeded || 0, failed: s?.failed || 0 },
        });
    }
    return out;
}

const PARAM_TYPES = new Set(['text', 'enum', 'int', 'number', 'bool', 'media']);
const PRICE_UNITS = new Set(['megapixel', 'image', 'second', 'kchar', 'request', 'mtok']);
const OUTPUT_KINDS = new Set(['image', 'video', 'audio', 'model3d', 'text']);

// A bad spec would fail every job for that model, so it is checked before it is saved.
function validateSpec({ params, inputMap, outputMap, pricing }) {
    if (params !== undefined) {
        const names = new Set();
        for (const p of params) {
            if (!/^[a-z][a-z0-9_]{0,39}$/.test(p.name || '') || names.has(p.name)) throw badRequest(`Parameter names must be unique lower-case identifiers: "${p.name}".`);
            names.add(p.name);
            if (!PARAM_TYPES.has(p.type)) throw badRequest(`Parameter ${p.name} has an unknown type.`);
            if (!p.label) throw badRequest(`Parameter ${p.name} needs a label.`);
            if (p.type === 'enum' && !(Array.isArray(p.values) && p.values.length && p.values.every((v) => typeof v === 'string'))) throw badRequest(`Parameter ${p.name} needs a list of text values.`);
            if ((p.type === 'int' || p.type === 'number') && !(Number.isFinite(p.min) && Number.isFinite(p.max) && p.min <= p.max)) throw badRequest(`Parameter ${p.name} needs min and max.`);
            if (p.type === 'media' && !['image', 'audio'].includes(p.media)) throw badRequest(`Parameter ${p.name} must say whether it takes an image or audio.`);
        }
    }
    if (inputMap !== undefined && (!inputMap || Array.isArray(inputMap))) throw badRequest('The input map must be an object.');
    if (outputMap !== undefined) {
        if (!OUTPUT_KINDS.has(outputMap?.kind)) throw badRequest('The output map needs a kind: image, video, audio, model3d or text.');
        if (outputMap.kind !== 'text' && !outputMap.list) throw badRequest('The output map needs the path to the results ("list").');
    }
    if (pricing) {
        if (!PRICE_UNITS.has(pricing.unit)) throw badRequest('Price unit must be megapixel, image, second, kchar, request or mtok.');
        if (pricing.unit === 'mtok' && !(Number.isInteger(pricing.outputUsdMicros) && pricing.outputUsdMicros > 0)) throw badRequest('Text prices need outputUsdMicros: the price of a million output tokens.');
        if (!Number.isInteger(pricing.usdMicros) || pricing.usdMicros <= 0) throw badRequest('Price must be a positive whole number of USD millionths.');
    }
}

const MODEL_COLUMNS = {
    name: 'name', description: 'description', family: 'family', providerModelId: 'provider_model_id', enabled: 'enabled', creditsOverride: 'credits_override',
    tier: 'tier', sort: 'sort', commercialUse: 'commercial_use', licenceNote: 'licence_note', docUrl: 'doc_url', typicalSeconds: 'typical_seconds',
    params: 'params', inputMap: 'input_map', outputMap: 'output_map', constraints: 'constraints', pricing: 'pricing', priceBasis: 'price_basis',
    qualityScore: 'quality_score', qualitySource: 'quality_source',
};
const JSON_COLUMNS = new Set(['params', 'inputMap', 'outputMap', 'constraints', 'pricing']);
// Changing any of these means the earlier successful run no longer proves anything.
const REVERIFY = ['providerModelId', 'params', 'inputMap', 'outputMap'];

async function updateModel(actorId, modelId, patch) {
    store.invalidate();
    const current = await store.get(modelId);
    if (!current) throw notFound('Unknown model.');
    validateSpec(patch);
    const score = patch.qualityScore !== undefined ? patch.qualityScore : current.qualityScore;
    const sourceText = patch.qualitySource !== undefined ? patch.qualitySource : current.qualitySource;
    if (score !== null && score !== undefined && !sourceText) throw badRequest('A quality score needs its source: which benchmark, run when.', { qualitySource: ['Required.'] });
    const sets = [];
    const args = [modelId];
    for (const [key, column] of Object.entries(MODEL_COLUMNS)) {
        if (patch[key] === undefined) continue;
        args.push(JSON_COLUMNS.has(key) && patch[key] !== null ? JSON.stringify(patch[key]) : patch[key]);
        sets.push(`${column} = $${args.length}`);
    }
    if (!sets.length) return;
    const changed = REVERIFY.some((k) => patch[k] !== undefined && JSON.stringify(patch[k]) !== JSON.stringify(current[k]));
    if (changed) sets.push('verified_at = NULL', 'verified_job_id = NULL', 'version = version + 1');
    const priceChanged = patch.pricing !== undefined && JSON.stringify(patch.pricing) !== JSON.stringify(current.pricing);
    if (priceChanged) {
        sets.push('price_checked_at = now()');
        if (patch.priceBasis === undefined) sets.push(patch.pricing ? "price_basis = 'listed'" : "price_basis = 'none'");
    }
    args.push(actorId);
    await db.tx(async (c) => {
        await c.query(`UPDATE models SET ${sets.join(', ')}, updated_at = now(), updated_by = $${args.length} WHERE id = $1`, args);
        if (priceChanged) {
            await c.query('INSERT INTO model_price_history (model_id, pricing, basis, source, changed_by) VALUES ($1, $2, $3, $4, $5)',
                [modelId, patch.pricing ? JSON.stringify(patch.pricing) : null, patch.priceBasis || (patch.pricing ? 'listed' : 'none'), 'admin', actorId]);
        }
        await audit.log(c, { actorId, action: 'model.update', targetType: 'model', targetId: modelId, details: { ...patch, reverificationRequired: changed } });
    });
    store.invalidate();
}

async function createModel(actorId, input) {
    for (const key of ['name', 'providerModelId', 'params', 'inputMap', 'outputMap']) if (input[key] === undefined) throw badRequest(`${key} is required.`);
    validateSpec(input);
    const provider = await providerStore.get(input.providerId);
    if (!provider) throw badRequest('Unknown provider.');
    try {
        await db.query(
            `INSERT INTO models (id, family, provider_id, provider_model_id, name, description, media, task, tier, params, input_map, output_map, constraints,
                    pricing, price_basis, price_checked_at, commercial_use, licence_note, doc_url, enabled, updated_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, false, $20)`,
            [input.id, input.family || input.id, input.providerId, input.providerModelId, input.name, input.description || '', input.media, input.task, input.tier || 'quality',
                JSON.stringify(input.params), JSON.stringify(input.inputMap), JSON.stringify(input.outputMap), JSON.stringify(input.constraints || {}),
                input.pricing ? JSON.stringify(input.pricing) : null, input.priceBasis || (input.pricing ? 'listed' : 'none'), input.pricing ? new Date() : null,
                input.commercialUse || 'unverified', input.licenceNote || null, input.docUrl || null, actorId],
        );
    } catch (err) {
        if (err.code === '23505') throw conflict('A model with that id already exists.');
        if (err.code === '23503') throw badRequest('Unknown category.');
        throw err;
    }
    await audit.log(db, { actorId, action: 'model.create', targetType: 'model', targetId: input.id });
    store.invalidate();
}

async function modelHistory(modelId) {
    const { rows } = await db.query('SELECT pricing, basis, source, created_at FROM model_price_history WHERE model_id = $1 ORDER BY id DESC LIMIT 50', [modelId]);
    return rows;
}

// ---- routing -----------------------------------------------------------------------------

async function routingRules() {
    const { rows } = await db.query(
        `SELECT m.family, MIN(m.name) AS name, COUNT(*)::int AS members, array_agg(m.provider_id ORDER BY m.provider_id) AS providers,
                COALESCE(r.strategy, 'priority') AS strategy, COALESCE(r.failover, true) AS failover
         FROM models m LEFT JOIN routing_rules r ON r.family = m.family GROUP BY m.family, r.strategy, r.failover HAVING COUNT(*) > 1 ORDER BY m.family`,
    );
    return rows;
}

async function setRoutingRule(actorId, family, { strategy, failover }) {
    const { rows } = await db.query('SELECT 1 FROM models WHERE family = $1 LIMIT 1', [family]);
    if (!rows.length) throw notFound('Unknown model family.');
    await db.query(
        `INSERT INTO routing_rules (family, strategy, failover, updated_by, updated_at) VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (family) DO UPDATE SET strategy = $2, failover = $3, updated_by = $4, updated_at = now()`,
        [family, strategy, failover, actorId],
    );
    await audit.log(db, { actorId, action: 'routing.update', targetType: 'family', targetId: family, details: { strategy, failover } });
}

// ---- usage and contribution ---------------------------------------------------------------

async function usageReport(days = 30) {
    const since = `created_at > now() - make_interval(days => $1)`;
    const cost = 'COALESCE(provider_billed_usd_micros, actual_cost_usd_micros)';
    const group = async (column) => (await db.query(
        `SELECT ${column} AS key, COUNT(*)::int AS requests,
                COUNT(*) FILTER (WHERE status = 'succeeded')::int AS succeeded, COUNT(*) FILTER (WHERE status = 'failed')::int AS failed,
                COALESCE(SUM(charged_credits), 0)::bigint AS credits, COALESCE(SUM(${cost}), 0)::bigint AS cost_usd_micros,
                COALESCE(SUM(provider_billed_usd_micros), 0)::bigint AS billed_usd_micros, COUNT(provider_billed_at)::int AS billed_jobs
         FROM generation_jobs WHERE ${since} GROUP BY 1 ORDER BY cost_usd_micros DESC`,
        [days],
    )).rows.map((r) => ({ key: r.key, requests: r.requests, succeeded: r.succeeded, failed: r.failed, credits: r.credits, costUsdMicros: r.cost_usd_micros, billedUsdMicros: r.billed_usd_micros, billedJobs: r.billed_jobs }));

    const [byProvider, byModel, byChannel, { rows: [rev] }, rate, trend] = await Promise.all([
        group('provider'), group('model_id'), group('channel'),
        db.query(`SELECT COALESCE(SUM(amount_minor - refunded_minor), 0)::bigint AS net_minor FROM payments
                  WHERE status IN ('captured','partially_refunded','refunded') AND currency = 'INR' AND ${since}`, [days]),
        settings.get('usd_inr_rate'),
        usageSeries(days),
    ]);
    const sum = (key) => byProvider.reduce((s, r) => s + Number(r[key]), 0);
    const costUsdMicros = sum('costUsdMicros');
    // Contribution needs one currency. Without a rate entered by finance we show both sides and
    // no difference, rather than invent an exchange rate.
    const providerCostInrMinor = rate ? Math.round((costUsdMicros / 1e6) * rate * 100) : null;
    return {
        days,
        totals: { requests: sum('requests'), succeeded: sum('succeeded'), failed: sum('failed'), creditsCharged: sum('credits'), costUsdMicros, billedUsdMicros: sum('billedUsdMicros'), billedJobs: sum('billedJobs') },
        revenueInrMinor: rev.net_minor,
        usdInrRate: rate,
        providerCostInrMinor,
        contributionInrMinor: providerCostInrMinor === null ? null : Number(rev.net_minor) - providerCostInrMinor,
        byProvider, byModel, byChannel, trend,
    };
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
    // A Razorpay plan has a fixed price, so a new price needs a new one.
    if (patch.priceMinor !== undefined && patch.razorpayPlanId === undefined) {
        sets.push(`razorpay_plan_id = CASE WHEN price_minor = $${args.push(patch.priceMinor)} THEN razorpay_plan_id END`);
    }
    const { rowCount } = await db.query(`UPDATE plans SET ${sets.join(', ')}, updated_at = now() WHERE code = $1`, args);
    if (!rowCount) throw notFound('Unknown plan.');
    await audit.log(db, { actorId, action: 'plan.update', targetType: 'plan', targetId: code, details: patch });
}

async function updatePack(actorId, code, patch) {
    const cols = { name: 'name', credits: 'credits', priceMinor: 'price_minor', usdPriceMinor: 'usd_price_minor', validDays: 'valid_days', active: 'active' };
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
async function recentOutputs({ kind, limit = 60 }, actorId) {
    await audit.log(db, { actorId, action: 'content.view_recent_outputs', targetType: 'output', details: { kind: kind || null } });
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

const removeOutput = (actorId, outputId, reason) => require('./moderation').takeDown(actorId, 'output', outputId, reason);

// Customers' API keys, without anything that would let staff use one.
async function apiKeys({ limit = 100 } = {}) {
    const { rows } = await db.query(
        `SELECT k.id, k.user_id, k.name, k.prefix, k.scopes, k.monthly_credit_limit, k.last_used_at, k.created_at, k.revoked_at,
                (SELECT COUNT(*)::int FROM api_usage u WHERE u.api_key_id = k.id AND u.created_at > now() - interval '30 days') AS requests_30d,
                (SELECT COALESCE(SUM(j.charged_credits), 0)::int FROM generation_jobs j WHERE j.api_key_id = k.id AND j.created_at > now() - interval '30 days') AS credits_30d
         FROM api_keys k ORDER BY k.revoked_at NULLS FIRST, k.last_used_at DESC NULLS LAST LIMIT $1`,
        [limit],
    );
    return rows.map((r) => ({
        id: r.id, userId: r.user_id, name: r.name, prefix: r.prefix, scopes: r.scopes, monthlyCreditLimit: r.monthly_credit_limit,
        lastUsedAt: r.last_used_at, createdAt: r.created_at, revokedAt: r.revoked_at, requests30d: r.requests_30d, credits30d: r.credits_30d,
    }));
}

async function revokeApiKey(actorId, keyId, reason) {
    const { rowCount } = await db.query('UPDATE api_keys SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [keyId]);
    if (!rowCount) throw notFound('No active key with that id.');
    await audit.log(db, { actorId, action: 'api_key.revoke_by_staff', targetType: 'api_key', targetId: keyId, details: { reason } });
}

async function automationHealth() {
    const { rows: [r] } = await db.query(
        `SELECT (SELECT EXTRACT(EPOCH FROM now() - MAX(seen_at))::int FROM worker_heartbeats) AS worker_age,
                (SELECT COUNT(*)::int FROM post_targets WHERE status = 'publishing') AS publishing,
                (SELECT COUNT(*)::int FROM media_tasks WHERE status IN ('queued', 'running')) AS video_waiting,
                (SELECT COUNT(*)::int FROM workflow_schedules WHERE active) AS schedules,
                (SELECT COUNT(*)::int FROM social_connections WHERE status = 'needs_reconnect') AS reconnect`,
    );
    return { workerSeenSecondsAgo: r.worker_age, publishing: r.publishing, videoWaiting: r.video_waiting, schedules: r.schedules, accountsNeedingReconnect: r.reconnect };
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
    const [balances, accountBlocked] = dbOk ? await Promise.all([providerBilling.balances(), providerBilling.blockedRecently()]) : [[], []];
    const providerList = [];
    if (dbOk) {
        for (const p of (await providerStore.all()).values()) {
            if (p.adapter) providerList.push({ name: p.id, configured: await providerStore.configured(p.id), circuitOpen: providerStore.circuitOpen(p) });
        }
    }
    return {
        database: dbOk,
        paymentSpine: { enabled: require('./paymentSpine').isEnabled(), ...(spine || {}) },
        balances,
        accountBlocked,
        storage: storage.driver,
        providers: providerList,
        payments: { razorpay: razorpay.isConfigured(), webhooks: razorpay.webhooksConfigured() },
        providerWebhooks: Boolean(config.webhookBase),
        queue,
        failingPaymentWebhooks: webhooks.failing,
        ledger: dbOk ? await require('./reports').reconciliation(5) : null,
        automation: dbOk ? await automationHealth() : null,
    };
}

async function jobDetail(jobId, actorId) {
    const { rows: [j] } = await db.query('SELECT * FROM generation_jobs WHERE id = $1', [jobId]);
    if (!j) throw notFound('Generation not found.');
    // This shows a customer's prompt and results.
    await audit.log(db, { actorId, action: 'content.view_generation', targetType: 'job', targetId: jobId, details: { ownerId: j.user_id } });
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
    models, updateModel, createModel, modelHistory, routingRules, setRoutingRule, usageReport, updateSettings, plans, updatePlan, updatePack, listPayments, listSubscriptions,
    listCoupons, createCoupon, setCouponActive, recentOutputs, removeOutput, systemHealth, apiKeys, revokeApiKey,
};
