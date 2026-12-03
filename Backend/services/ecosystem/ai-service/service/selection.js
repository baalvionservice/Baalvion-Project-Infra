'use strict';
// Picks a model for a task: which ones can do what was asked, what each costs, and which fits the
// customer's mode and budget. Providers never appear here; a new provider's models take part as
// soon as they are rows in the registry.
const db = require('../db/pool');
const store = require('../registry/store');
const catalog = require('../registry/catalog');
const providers = require('./providers');
const { rank, explain, MODES } = require('../selection/rank');
const { badRequest, unavailable, AppError } = require('../utils/errors');

const minSamples = () => Number(process.env.ROUTING_MIN_SAMPLES || 20);

async function measurements(modelIds) {
    if (!modelIds.length) return new Map();
    const { rows } = await db.query(
        `SELECT model_id,
                COUNT(*) FILTER (WHERE status = 'succeeded')::int AS ok,
                COUNT(*) FILTER (WHERE status = 'failed' AND provider_error)::int AS failed,
                percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM completed_at - submitted_at))
                    FILTER (WHERE status = 'succeeded' AND submitted_at IS NOT NULL) AS median_seconds
         FROM generation_jobs WHERE completed_at > now() - interval '7 days' AND model_id = ANY($1) GROUP BY model_id`,
        [modelIds],
    );
    return new Map(rows.map((r) => [r.model_id, r]));
}

async function preferences(userId) {
    const { rows: [p] } = await db.query('SELECT selection_mode, max_credits, excluded_providers FROM user_preferences WHERE user_id = $1', [userId]);
    return { mode: p?.selection_mode || 'auto', maxCredits: p?.max_credits ?? null, excludedProviders: p?.excluded_providers || [] };
}

async function savePreferences(userId, { mode, maxCredits, excludedProviders }) {
    await db.query(
        `INSERT INTO user_preferences (user_id, selection_mode, max_credits, excluded_providers, updated_at) VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (user_id) DO UPDATE SET selection_mode = $2, max_credits = $3, excluded_providers = $4, updated_at = now()`,
        [userId, mode, maxCredits ?? null, excludedProviders || []],
    );
    return preferences(userId);
}

// Only settings a model declares are sent to it; asking for one it lacks rules it out rather
// than silently dropping what the customer wanted.
function incompatibility(model, params) {
    const declared = new Map(model.params.map((p) => [p.name, p]));
    for (const [name, value] of Object.entries(params)) {
        if (value === undefined || value === null || value === '') continue;
        const spec = declared.get(name);
        if (!spec) return `does not support "${name.replace(/_/g, ' ')}"`;
        if (spec.type === 'enum' && !spec.values.includes(value)) return `does not offer ${name.replace(/_/g, ' ')} "${value}"`;
        if ((spec.type === 'int' || spec.type === 'number') && (value < spec.min || value > spec.max)) return `allows ${name.replace(/_/g, ' ')} from ${spec.min} to ${spec.max}`;
    }
    const missing = model.params.find((p) => p.required && p.default === undefined && (params[p.name] === undefined || params[p.name] === ''));
    return missing ? `needs ${missing.label.toLowerCase()}` : null;
}

async function evaluate({ task, params = {}, channel, maxCredits = null, excludedProviders = [], resolveMedia }) {
    const models = [...(await store.all()).values()].filter((m) => m.task === task && m.enabled);
    if (!models.length) throw badRequest('No model offers that task.', { task: ['Unknown or empty task.'] });
    const seen = await measurements(models.map((m) => m.id));
    const out = [];
    for (const model of models) {
        const provider = await providers.get(model.providerId);
        if (!provider?.enabled || !provider.adapter) continue;
        const m = seen.get(model.id);
        const samples = m?.ok || 0;
        const entry = {
            model,
            priority: provider.priority,
            providerName: provider.name,
            quality: { score: model.qualityScore ?? null, source: model.qualitySource || null },
            seconds: samples >= minSamples()
                ? { value: Math.round(Number(m.median_seconds)), measured: true }
                : { value: model.typicalSeconds || null, measured: false },
            successRate: m && samples + m.failed >= minSamples() ? samples / (samples + m.failed) : null,
            credits: null,
            excluded: null,
            unavailable: null,
            params: null,
            media: {},
            quote: null,
        };
        out.push(entry);
        if (excludedProviders.includes(model.providerId)) { entry.excluded = 'you excluded this provider'; continue; }
        entry.excluded = incompatibility(model, params);
        if (entry.excluded) continue;
        try {
            entry.params = catalog.parseParams(model, params);
            entry.media = await resolveMedia(model, entry.params);
        } catch (err) {
            if (!(err instanceof AppError)) throw err;
            entry.excluded = Object.values(err.details || {}).flat()[0]?.toLowerCase() || err.message;
            continue;
        }
        entry.quote = await catalog.quote(model, entry.params, entry.media);
        entry.credits = entry.quote.credits;
        if (entry.credits === null) { entry.excluded = 'has no published price'; continue; }
        if (maxCredits && entry.credits > maxCredits) { entry.excluded = `costs ${entry.credits} credits, over your limit`; continue; }
        entry.unavailable = await catalog.unavailableReason(model, channel);
        if (!entry.unavailable && providers.circuitOpen(provider)) entry.unavailable = 'provider_unhealthy';
    }
    return out;
}

const present = (c) => ({
    modelId: c.model.id,
    name: c.model.name,
    provider: { id: c.model.providerId, name: c.providerName },
    tier: c.model.tier,
    credits: c.credits,
    priceBasis: c.model.priceBasis,
    quality: c.quality.score === null ? { score: null, source: null } : c.quality,
    seconds: c.seconds,
    successRate: c.successRate,
    score: c.score ?? null,
    available: c.excluded === null && c.unavailable === null,
    unavailableReason: c.unavailable,
    excludedBecause: c.excluded,
    capabilities: c.model.params.map((p) => ({ name: p.name, label: p.label, type: p.type, values: p.values, min: p.min, max: p.max, media: p.media })),
});

function notes(candidates, qualityBasis) {
    const out = [];
    if (qualityBasis !== 'benchmark') out.push('No benchmark data: quality is ranked by catalogue tier, which is an editorial label.');
    if (candidates.some((c) => c.model.priceBasis !== 'live_api')) out.push('Prices are the providers\' listed prices, not confirmed live.');
    if (!candidates.every((c) => c.seconds.measured)) out.push('Speed and reliability are not measured yet for some models.');
    return out;
}

// What the customer sees before generating. Works with no provider connected: the ranking is then
// of what would be used, and says so.
async function recommend(userId, { task, mode, maxCredits, params, channel, resolveMedia }) {
    const prefs = await preferences(userId);
    const useMode = mode || prefs.mode;
    if (!MODES.includes(useMode)) throw badRequest('Unknown mode.', { mode: [`One of ${MODES.join(', ')}.`] });
    const budget = maxCredits ?? prefs.maxCredits;
    const all = await evaluate({ task, params, channel, maxCredits: budget, excludedProviders: prefs.excludedProviders, resolveMedia });
    const compatible = all.filter((c) => c.excluded === null);
    const ready = compatible.filter((c) => c.unavailable === null);
    const pool = ready.length ? ready : compatible;
    const ranked = pool.length ? rank(pool, useMode) : null;
    const best = ranked?.list[0] || null;
    const order = new Map((ranked?.list || []).map((c, i) => [c.model.id, i]));
    const candidates = [...all].sort((a, b) => (order.get(a.model.id) ?? 1000) - (order.get(b.model.id) ?? 1000));
    return {
        task,
        mode: useMode,
        maxCredits: budget,
        canGenerate: ready.length > 0,
        recommended: best ? { ...present(best), score: best.score ?? null } : null,
        explanation: best
            ? `${explain(useMode, ranked, best, { maxCredits: budget })}${ready.length ? '' : ' No model for this task is connected yet, so nothing can be generated.'}`
            : 'No model supports every setting within your budget.',
        qualityBasis: ranked?.qualityBasis || null,
        signals: ranked?.signals || [],
        notes: notes(compatible, ranked?.qualityBasis),
        candidates: candidates.map((c) => present(ranked?.list.find((r) => r.model.id === c.model.id) || c)),
    };
}

// The choice for a real generation, in the shape routing.choose returns. The same model offered
// by another provider is kept as a fallback only if it costs no more than what is reserved.
// A different model is never substituted after the fact.
async function choose(userId, { task, mode, maxCredits, params, channel, resolveMedia }) {
    const prefs = await preferences(userId);
    const useMode = mode || prefs.mode;
    if (!MODES.includes(useMode)) throw badRequest('Unknown mode.', { mode: [`One of ${MODES.join(', ')}.`] });
    const budget = maxCredits ?? prefs.maxCredits;
    const all = await evaluate({ task, params, channel, maxCredits: budget, excludedProviders: prefs.excludedProviders, resolveMedia });
    const compatible = all.filter((c) => c.excluded === null);
    if (!compatible.length) {
        throw new AppError('NO_MODEL_MATCHES', 'No model supports every setting within your budget.', 400, { models: all.map((c) => `${c.model.name} ${c.excluded}.`) });
    }
    const ready = compatible.filter((c) => c.unavailable === null);
    if (!ready.length) throw unavailable('No model for this task is available yet.', 'NO_MODEL_AVAILABLE');
    const ranked = rank(ready, useMode);
    const [chosen, ...rest] = ranked.list;
    const fallbacks = rest.filter((c) => c.model.family === chosen.model.family && c.credits <= chosen.credits);
    return {
        chosen: { model: chosen.model, params: chosen.params, media: chosen.media, quote: chosen.quote },
        fallbacks: fallbacks.map((c) => ({ model: c.model, params: c.params, media: c.media, quote: c.quote })),
        routing: { strategy: useMode, reason: explain(useMode, ranked, chosen, { maxCredits: budget }), requested: 'auto', task },
    };
}

module.exports = { recommend, choose, preferences, savePreferences, MODES };
