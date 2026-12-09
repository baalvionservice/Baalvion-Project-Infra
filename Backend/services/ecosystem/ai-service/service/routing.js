'use strict';
// Chooses which provider serves a request. A request names a model or a model family
// ("flux-dev" is the same model offered by several providers). Only members that are available
// on the caller's channel AND accept the caller's settings are ever candidates.
const db = require('../db/pool');
const store = require('../registry/store');
const catalog = require('../registry/catalog');
const providers = require('./providers');
const { badRequest, notFound, unavailable, AppError } = require('../utils/errors');

const STRATEGIES = ['priority', 'lowest_cost', 'fastest', 'balanced'];
// Latency and failure figures are only used once every candidate has this many recent results.
const minSamples = () => Number(process.env.ROUTING_MIN_SAMPLES || 20);

async function candidatesFor(ref, providerPref) {
    let models = await store.family(ref);
    if (!models.length) {
        const one = await store.get(ref);
        models = one ? [one] : [];
    }
    if (!models.length) throw notFound('Unknown model.');
    if (providerPref) {
        models = models.filter((m) => m.providerId === providerPref);
        if (!models.length) throw badRequest('That provider does not offer this model.', { provider: ['Not offered for this model.'] });
    }
    return models;
}

const UNAVAILABLE_MESSAGE = {
    provider_not_configured: 'This model is not connected yet.',
    unpriced: 'This model is not priced yet.',
};

const unavailableError = (reason) => unavailable(UNAVAILABLE_MESSAGE[reason] || 'This model is not available yet.', `MODEL_${reason.toUpperCase()}`);

// Returns eligible candidates, plus the ones that fit the request but cannot run right now.
async function evaluate({ ref, providerPref, channel, rawParams, resolveMedia }) {
    const models = await candidatesFor(ref, providerPref);
    const eligible = [];
    const blocked = [];
    const rejected = [];
    for (const model of models) {
        // A switched-off model does not exist for customers.
        if (channel !== 'staff_test' && !model.enabled) continue;
        try {
            const params = catalog.parseParams(model, rawParams);
            const media = await resolveMedia(model, params);
            const quote = await catalog.quote(model, params, media);
            const provider = await providers.get(model.providerId);
            let reason = await catalog.unavailableReason(model, channel);
            if (!reason && providers.circuitOpen(provider)) reason = 'provider_unhealthy';
            const entry = { model, params, media, quote, provider, reason };
            (reason ? blocked : eligible).push(entry);
        } catch (err) {
            if (!(err instanceof AppError)) throw err;
            rejected.push(err);
        }
    }
    if (!eligible.length && !blocked.length) {
        if (rejected.length) throw rejected[0];
        throw notFound('Unknown model.');
    }
    return { eligible, blocked };
}

async function stats(modelIds) {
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

const byPriority = (a, b) => a.provider.priority - b.provider.priority || a.model.sort - b.model.sort;

async function order(candidates, strategy) {
    const list = [...candidates].sort(byPriority);
    if (list.length < 2) return { list, reason: 'only eligible provider' };
    if (strategy === 'priority') return { list, reason: 'configured provider priority' };

    if (strategy === 'lowest_cost') {
        if (list.some((c) => c.quote.usdMicros === null)) return { list, reason: 'configured priority: not every candidate has a price' };
        list.sort((a, b) => a.quote.usdMicros - b.quote.usdMicros || byPriority(a, b));
        const live = list.every((c) => c.model.priceBasis === 'live_api');
        return { list, reason: live ? 'lowest verified provider price' : 'lowest listed provider price' };
    }

    const s = await stats(list.map((c) => c.model.id));
    const enough = list.every((c) => (s.get(c.model.id)?.ok || 0) >= minSamples());
    if (!enough) {
        return { list, reason: `configured priority: fewer than ${minSamples()} recent results for some candidates` };
    }
    const seconds = (c) => Number(s.get(c.model.id).median_seconds);
    if (strategy === 'fastest') {
        list.sort((a, b) => seconds(a) - seconds(b) || byPriority(a, b));
        return { list, reason: 'lowest median generation time over 7 days' };
    }
    const maxCost = Math.max(...list.map((c) => c.quote.usdMicros || 0)) || 1;
    const maxTime = Math.max(...list.map(seconds)) || 1;
    const failureRate = (c) => { const r = s.get(c.model.id); return r.failed / Math.max(1, r.ok + r.failed); };
    const score = (c) => 0.5 * ((c.quote.usdMicros ?? maxCost) / maxCost) + 0.3 * (seconds(c) / maxTime) + 0.2 * failureRate(c);
    list.sort((a, b) => score(a) - score(b) || byPriority(a, b));
    return { list, reason: 'balance of price, speed and failure rate over 7 days' };
}

async function ruleFor(family) {
    const { rows: [r] } = await db.query('SELECT strategy, failover FROM routing_rules WHERE family = $1', [family]);
    return r || { strategy: 'priority', failover: true };
}

// The choice for a real request: the first candidate, with cheaper-or-equal ones kept as
// fallbacks when the caller left the choice of provider to us.
async function choose({ ref, providerPref, strategy, channel, rawParams, resolveMedia }) {
    if (strategy && !STRATEGIES.includes(strategy)) throw badRequest('Unknown routing strategy.', { routing: [`One of ${STRATEGIES.join(', ')}.`] });
    const { eligible, blocked } = await evaluate({ ref, providerPref, channel, rawParams, resolveMedia });
    if (!eligible.length) throw unavailableError(blocked.sort(byPriority)[0].reason);
    const rule = await ruleFor(eligible[0].model.family);
    const used = strategy || rule.strategy;
    const { list, reason } = await order(eligible, used);
    const [chosen, ...rest] = list;
    const fallbacks = !providerPref && rule.failover ? rest.filter((c) => c.quote.credits <= chosen.quote.credits) : [];
    return { chosen, fallbacks, routing: { strategy: used, reason, requested: ref, ...(providerPref ? { provider: providerPref } : {}) } };
}

async function estimate(args) {
    const { eligible, blocked } = await evaluate(args);
    const pick = eligible.length ? (await order(eligible, args.strategy || (await ruleFor(eligible[0].model.family)).strategy)).list[0] : blocked.sort(byPriority)[0];
    return { credits: pick.quote.credits, available: !pick.reason, unavailableReason: pick.reason, model: pick.model.id, provider: pick.model.providerId };
}

module.exports = { choose, estimate, STRATEGIES };
