'use strict';
// Model records, cached briefly. Admin writes call invalidate().
const db = require('../db/pool');

const TTL_MS = 5000;
let cache = null;
let loadedAt = 0;

const fromRow = (r) => ({
    id: r.id, family: r.family, providerId: r.provider_id, providerModelId: r.provider_model_id, name: r.name, description: r.description,
    media: r.media, task: r.task, tier: r.tier, params: r.params, inputMap: r.input_map, outputMap: r.output_map, constraints: r.constraints || {},
    pricing: r.pricing, priceBasis: r.price_basis, priceCheckedAt: r.price_checked_at, creditsOverride: r.credits_override,
    commercialUse: r.commercial_use, licenceNote: r.licence_note, docUrl: r.doc_url, typicalSeconds: r.typical_seconds, enabled: r.enabled,
    verifiedAt: r.verified_at, qualityScore: r.quality_score, qualitySource: r.quality_source, version: r.version, sort: r.sort, updatedAt: r.updated_at,
});

async function all() {
    if (cache && Date.now() - loadedAt < TTL_MS) return cache;
    const { rows } = await db.query('SELECT * FROM models ORDER BY sort, id');
    cache = new Map(rows.map((r) => [r.id, fromRow(r)]));
    loadedAt = Date.now();
    return cache;
}

const get = async (id) => (await all()).get(id) || null;
const peek = (id) => cache?.get(id) || null;
const family = async (name) => [...(await all()).values()].filter((m) => m.family === name);
const invalidate = () => { cache = null; };

module.exports = { all, get, peek, family, invalidate };
