'use strict';
/**
 * Change history for integration keys: who added, rotated, switched, tested or removed which key.
 * It stores names only (provider, which fields were touched), never a value, a hint or any part of one.
 * Recording must never block a key change, so a failure is logged and swallowed.
 */
const { sequelize } = require('../models');
const { logger } = require('../platform/logger');

const ACTIONS = ['created', 'rotated', 'updated', 'enabled', 'disabled', 'tested', 'removed'];

/**
 * Pure: what did this save change? `sentSecrets` are the secret fields in the request (blank = kept).
 * @returns {{ actions: string[], fields: string[] }}
 */
function describeChange({ existing, body }) {
    const sent = Object.entries((body && body.secrets) || {}).filter(([, v]) => v !== '' && v != null).map(([k]) => k);
    if (!existing) return { actions: ['created'], fields: sent.sort() };
    const actions = [];
    const fields = [...sent];
    if (sent.length) actions.push('rotated');
    if (body.enabled != null && Boolean(body.enabled) !== Boolean(existing.enabled)) actions.push(body.enabled ? 'enabled' : 'disabled');
    if (body.config != null) {
        const before = existing.config || {};
        const changed = Object.keys({ ...before, ...body.config }).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(body.config[k]));
        if (changed.length) { actions.push('updated'); fields.push(...changed.map((k) => `config.${k}`)); }
    }
    if (body.label != null && body.label !== existing.label) { if (!actions.includes('updated')) actions.push('updated'); fields.push('label'); }
    return { actions, fields: [...new Set(fields)].sort() };
}

async function record({ website, provider, category, action, fields = [], actorId = null, detail = null }) {
    try {
        await sequelize.query(
            `INSERT INTO cms.cms_integration_events (website_id, website_slug, provider, category, action, fields, actor_id, detail)
             VALUES (:websiteId, :slug, :provider, :category, :action, :fields::jsonb, :actorId, :detail)`,
            { replacements: { websiteId: website.id || null, slug: website.slug, provider, category: category || null, action, fields: JSON.stringify(fields), actorId, detail: detail ? String(detail).slice(0, 300) : null } },
        );
    } catch (err) {
        logger('keyHistory').error({ err: err.message }, 'key change not recorded');
    }
}

async function list({ limit = 100, provider, slug } = {}) {
    const where = [];
    const replacements = { limit: Math.min(Math.max(Number(limit) || 100, 1), 500) };
    if (provider) { where.push('provider = :provider'); replacements.provider = provider; }
    if (slug) { where.push('website_slug = :slug'); replacements.slug = slug; }
    const [rows] = await sequelize.query(
        `SELECT id, website_slug AS "websiteSlug", provider, category, action, fields, actor_id AS "actorId", detail, created_at AS "createdAt"
         FROM cms.cms_integration_events ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC, id DESC LIMIT :limit`,
        { replacements },
    );
    return rows;
}

module.exports = { describeChange, record, list, ACTIONS };
