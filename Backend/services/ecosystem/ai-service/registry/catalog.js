'use strict';
// What a model looks like to a caller: availability, price in credits, and parameter checking.
const { z } = require('zod');
const store = require('./store');
const engine = require('./engine');
const db = require('../db/pool');
const settings = require('../service/settings');
const providers = require('../service/providers');
const { badRequest, notFound } = require('../utils/errors');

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
    const key = `${model.id}:${model.version}:${new Date(model.updatedAt || 0).getTime()}`;
    if (!schemaCache.has(key)) {
        const shape = {};
        for (const spec of model.params) {
            let s = paramSchema(spec);
            if (spec.default !== undefined) s = s.default(spec.default);
            else if (!spec.required) s = s.optional();
            shape[spec.name] = s;
        }
        schemaCache.set(key, z.object(shape).strict());
    }
    return schemaCache.get(key);
}

function parseParams(model, raw) {
    const parsed = inputSchema(model).safeParse(raw || {});
    if (!parsed.success) {
        const details = {};
        for (const issue of parsed.error.issues) {
            if (issue.code === 'unrecognized_keys') {
                for (const k of issue.keys) (details[k] ||= []).push('This model does not support this setting.');
                continue;
            }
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

function creditsFor(usdMicros, basis) {
    if (usdMicros === null || usdMicros === undefined) return null;
    return Math.max(1, Math.ceil(usdMicros / basis));
}

// channel: 'app' (web studio), 'api' (developer API), 'staff_test' (verification by staff).
async function unavailableReason(model, channel) {
    const provider = await providers.get(model.providerId);
    if (!provider?.adapter) return 'no_adapter';
    const staff = channel === 'staff_test';
    if (!staff && !model.enabled) return 'disabled';
    if (!staff && !provider.enabled) return 'provider_disabled';
    if (!staff && !model.pricing && !model.creditsOverride) return 'unpriced';
    if (!(await providers.configured(model.providerId))) return 'provider_not_configured';
    if (staff && !provider.allow_testing) return 'testing_not_permitted';
    if (!staff && !(channel === 'api' ? provider.allow_api : provider.allow_app)) return 'not_permitted';
    // The provider's permission does not cover a model whose own licence forbids or was never read.
    if (!staff && model.commercialUse !== 'permitted') return model.commercialUse === 'restricted' ? 'licence_restricted' : 'licence_unreviewed';
    if (!staff && !model.verifiedAt) return 'unverified';
    return null;
}

async function describe(model, channel, basis) {
    const provider = await providers.get(model.providerId);
    const reason = await unavailableReason(model, channel);
    let perUnit = null;
    if (model.creditsOverride) perUnit = model.creditsOverride;
    // Text is billed by length, so the honest single figure is the most a short request can cost.
    else if (model.pricing?.unit === 'mtok') perUnit = creditsFor(engine.cost(model, { prompt: 'x'.repeat(1000) }), basis);
    else if (model.pricing) perUnit = creditsFor(model.pricing.usdMicros, basis);
    return {
        id: model.id,
        family: model.family,
        name: model.name,
        description: model.description,
        category: model.media,
        task: model.task,
        tier: model.tier,
        provider: { id: model.providerId, name: provider?.name || model.providerId },
        commercialUse: model.commercialUse,
        enabled: model.enabled,
        verified: Boolean(model.verifiedAt),
        available: reason === null,
        unavailableReason: reason,
        pricing: perUnit ? { unit: model.creditsOverride ? 'request' : model.pricing.unit === 'mtok' ? 'text' : model.pricing.unit, creditsPerUnit: perUnit } : null,
        // 'live_api' means read back from the provider's pricing API; anything else is an estimate
        // taken from published material.
        priceBasis: model.priceBasis,
        priceCheckedAt: model.priceCheckedAt,
        typicalSeconds: model.typicalSeconds || null,
        version: model.version,
        params: model.params.map(({ name, type, values, labels, min, max, step, default: def, required, label, media, advanced }) => ({
            name, type, values, labels, min, max, step, default: def, required: Boolean(required), label, media, advanced: Boolean(advanced),
        })),
    };
}

async function list({ channel = 'app', includeDisabled = false } = {}) {
    const [models, basis] = await Promise.all([store.all(), settings.get('credit_cost_basis_usd_micros')]);
    const out = [];
    for (const m of models.values()) {
        const provider = await providers.get(m.providerId);
        if (!includeDisabled && (!m.enabled || !provider?.enabled || !provider.adapter)) continue;
        out.push(await describe(m, channel, basis));
    }
    return out;
}

async function describeOne(id, { channel = 'app', includeDisabled = false } = {}) {
    const model = await store.get(id);
    if (!model || (!model.enabled && !includeDisabled)) throw notFound('Unknown model.');
    return describe(model, channel, await settings.get('credit_cost_basis_usd_micros'));
}

// `media` carries resolved dimensions for models whose price depends on the source image.
async function quote(model, params, media = {}) {
    const basis = await settings.get('credit_cost_basis_usd_micros');
    const usdMicros = engine.cost(model, params, media);
    const credits = model.creditsOverride
        ? model.creditsOverride * (params.num_images || 1)
        : creditsFor(usdMicros, basis);
    return { usdMicros, credits, basis };
}

// Public list of providers that currently offer something.
async function publicProviders(channel = 'api') {
    const models = await list({ channel });
    const byId = new Map();
    for (const m of models) {
        const e = byId.get(m.provider.id) || { id: m.provider.id, name: m.provider.name, models: 0, availableModels: 0, categories: new Set() };
        e.models += 1;
        if (m.available) e.availableModels += 1;
        e.categories.add(m.task);
        byId.set(m.provider.id, e);
    }
    return [...byId.values()].map((p) => ({ ...p, categories: [...p.categories].sort() }));
}

const categories = async () => (await db.query('SELECT code, label, media FROM model_categories ORDER BY sort')).rows;

module.exports = { parseParams, creditsFor, unavailableReason, describe, list, describeOne, quote, publicProviders, categories };
