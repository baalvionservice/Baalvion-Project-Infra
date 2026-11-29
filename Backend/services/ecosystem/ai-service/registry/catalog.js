'use strict';
const { z } = require('zod');
const registry = require('./models');
const db = require('../db/pool');
const settings = require('../service/settings');
const providers = require('../providers');
const { badRequest, notFound, unavailable } = require('../utils/errors');

const mediaRef = z.object({ type: z.enum(['upload', 'output']), id: z.string().uuid() }).strict();

function paramSchema(spec) {
    switch (spec.type) {
        case 'text': {
            let s = z.string().trim();
            if (spec.min) s = s.min(spec.min, `${spec.label} is required.`);
            if (spec.max) s = s.max(spec.max, `${spec.label} must be at most ${spec.max} characters.`);
            return s;
        }
        case 'enum': return z.enum(spec.values);
        case 'int': return z.number().int().min(spec.min).max(spec.max);
        case 'number': return z.number().min(spec.min).max(spec.max);
        case 'bool': return z.boolean();
        case 'media': return mediaRef;
        default: throw new Error(`unknown param type ${spec.type}`);
    }
}

const schemaCache = new Map();
function inputSchema(model) {
    if (!schemaCache.has(model.id)) {
        const shape = {};
        for (const spec of model.params) {
            let s = paramSchema(spec);
            if (spec.default !== undefined) s = s.default(spec.default);
            else if (!spec.required) s = s.optional();
            shape[spec.name] = s;
        }
        schemaCache.set(model.id, z.object(shape).strict());
    }
    return schemaCache.get(model.id);
}

function parseParams(model, raw) {
    const parsed = inputSchema(model).safeParse(raw || {});
    if (!parsed.success) {
        const details = {};
        for (const issue of parsed.error.issues) {
            const key = issue.path.join('.') || '_';
            (details[key] ||= []).push(issue.message);
        }
        throw badRequest('Some settings are not valid for this model.', details);
    }
    // Empty optional text means "not set", not "send an empty string to the provider".
    const out = parsed.data;
    for (const spec of model.params) if (spec.type === 'text' && !spec.required && out[spec.name] === '') delete out[spec.name];
    return out;
}

async function overrides() {
    const { rows } = await db.query('SELECT model_id, enabled, credits_override FROM model_settings');
    return new Map(rows.map((r) => [r.model_id, r]));
}

function creditsFor(usdMicros, basis) {
    if (usdMicros === null || usdMicros === undefined) return null;
    return Math.max(1, Math.ceil(usdMicros / basis));
}

function describe(model, override, basis) {
    const priced = model.pricing !== null || Boolean(override?.credits_override);
    const enabled = override?.enabled ?? (model.defaultEnabled !== false && model.pricing !== null);
    const providerReady = providers.isConfigured(model.provider);
    let unavailableReason = null;
    if (!enabled) unavailableReason = 'disabled';
    else if (!priced) unavailableReason = 'unpriced';
    else if (!providerReady) unavailableReason = 'provider_not_configured';

    let fromCredits = null;
    if (override?.credits_override) fromCredits = override.credits_override;
    else if (model.pricing) fromCredits = creditsFor(model.pricing.usdMicros, basis);

    return {
        id: model.id,
        name: model.name,
        description: model.description,
        category: model.category,
        task: model.task,
        tier: model.tier,
        commercialUse: model.commercialUse,
        enabled,
        available: unavailableReason === null,
        unavailableReason,
        pricing: model.pricing ? { unit: model.pricing.unit, creditsPerUnit: fromCredits } : (override?.credits_override ? { unit: 'request', creditsPerUnit: override.credits_override } : null),
        typicalSeconds: model.typicalSeconds || null,
        params: model.params.map(({ name, type, values, labels, min, max, step, default: def, required, label, media, advanced }) => ({
            name, type, values, labels, min, max, step, default: def, required: Boolean(required), label, media, advanced: Boolean(advanced),
        })),
    };
}

async function list({ includeDisabled = false } = {}) {
    const [ov, basis] = await Promise.all([overrides(), settings.get('credit_cost_basis_usd_micros')]);
    return registry.MODELS
        .map((m) => describe(m, ov.get(m.id), basis))
        .filter((m) => includeDisabled || m.enabled);
}

async function describeOne(id, { includeDisabled = false } = {}) {
    const model = registry.get(id);
    if (!model) throw notFound('Unknown model.');
    const [ov, basis] = await Promise.all([overrides(), settings.get('credit_cost_basis_usd_micros')]);
    const d = describe(model, ov.get(id), basis);
    if (!d.enabled && !includeDisabled) throw notFound('Unknown model.');
    return d;
}

// The quote a generation is charged against. `media` carries resolved dimensions for models
// whose price depends on the source image.
async function quote(modelId, params, media = {}) {
    const model = registry.get(modelId);
    if (!model) throw notFound('Unknown model.');
    const override = (await overrides()).get(modelId);
    const basis = await settings.get('credit_cost_basis_usd_micros');
    const d = describe(model, override, basis);
    if (!d.enabled) throw notFound('Unknown model.');
    if (d.unavailableReason === 'unpriced') throw unavailable('This model is not priced yet.', 'MODEL_UNPRICED');

    const usdMicros = model.pricing ? model.estimate(params, media) : null;
    const credits = override?.credits_override
        ? override.credits_override * (params.num_images || 1)
        : creditsFor(usdMicros, basis);
    return { model, description: d, usdMicros, credits, basis };
}

module.exports = { list, describeOne, quote, parseParams, creditsFor, get: registry.get };
