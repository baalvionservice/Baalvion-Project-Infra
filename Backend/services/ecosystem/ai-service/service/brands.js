'use strict';
// Brand workspace: what a business looks and sounds like, applied when creating.
const db = require('../db/pool');
const storage = require('./storage');
const workspaces = require('./workspaces');
const moderation = require('./moderation');
const { badRequest, notFound, conflict } = require('../utils/errors');

const MAX_BRANDS = 25;
const MAX_SNIPPETS = 500;

async function present(r) {
    let logoUrl = null;
    if (r.logo_upload_id) {
        const { rows: [f] } = await db.query('SELECT storage_key FROM uploads WHERE id = $1 AND deleted_at IS NULL', [r.logo_upload_id]);
        if (f) logoUrl = await storage.signedUrl(f.storage_key);
    }
    return {
        id: r.id, name: r.name, tagline: r.tagline, description: r.description, voice: r.voice, visualStyle: r.visual_style, language: r.language,
        colors: r.colors, defaultHashtags: r.default_hashtags, descriptions: r.descriptions, preferences: r.preferences,
        logoUploadId: r.logo_upload_id, logoUrl, createdAt: r.created_at, updatedAt: r.updated_at,
    };
}

async function row(workspaceId, brandId) {
    const { rows: [b] } = await db.query('SELECT * FROM brands WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL', [brandId, workspaceId]);
    if (!b) throw notFound('Brand not found.');
    return b;
}

async function list(userId, ws) {
    const w = await workspaces.access(userId, ws, 'read');
    const { rows } = await db.query('SELECT * FROM brands WHERE organization_id = $1 AND deleted_at IS NULL ORDER BY created_at', [w.id]);
    return Promise.all(rows.map(present));
}

const get = async (userId, ws, brandId) => present(await row((await workspaces.access(userId, ws, 'read')).id, brandId));

const COLUMNS = {
    name: 'name', tagline: 'tagline', description: 'description', voice: 'voice', visualStyle: 'visual_style', language: 'language',
    colors: 'colors', defaultHashtags: 'default_hashtags', descriptions: 'descriptions', preferences: 'preferences', logoUploadId: 'logo_upload_id',
};
const JSON_COLUMNS = new Set(['colors', 'descriptions', 'preferences']);

async function logoBelongs(workspace, userId, uploadId) {
    const { rows } = await db.query(
        `SELECT 1 FROM uploads WHERE id = $1 AND kind = 'image' AND deleted_at IS NULL AND expires_at IS NULL
           AND (workspace_id = $2 OR ($3 AND user_id = $4 AND workspace_id IS NULL))`,
        [uploadId, workspace.id, workspace.kind === 'personal', userId],
    );
    if (!rows.length) throw badRequest('Choose an image from this workspace\'s library.', { logoUploadId: ['Not found.'] });
}

async function save(userId, ws, brandId, input) {
    const w = await workspaces.access(userId, ws, 'write');
    if (input.logoUploadId) await logoBelongs(w, userId, input.logoUploadId);
    for (const id of input.preferences?.accounts || []) {
        const { rows } = await db.query('SELECT 1 FROM social_profiles WHERE id = $1 AND organization_id = $2', [id, w.id]);
        if (!rows.length) throw badRequest('That account is not in this workspace.', { preferences: ['Unknown account.'] });
    }
    await moderation.screenText(input.name, input.tagline, input.description);
    const entries = Object.entries(COLUMNS).filter(([k]) => input[k] !== undefined);
    const values = entries.map(([k]) => (JSON_COLUMNS.has(k) ? JSON.stringify(input[k]) : input[k]));
    if (brandId) {
        await row(w.id, brandId);
        if (entries.length) {
            await db.query(`UPDATE brands SET ${entries.map(([, c], i) => `${c} = $${i + 2}`).join(', ')}, updated_at = now() WHERE id = $1`, [brandId, ...values]);
        }
        return present(await row(w.id, brandId));
    }
    const { rows: [{ n }] } = await db.query('SELECT COUNT(*)::int AS n FROM brands WHERE organization_id = $1 AND deleted_at IS NULL', [w.id]);
    if (n >= MAX_BRANDS) throw conflict(`A workspace can hold ${MAX_BRANDS} brands.`);
    const { rows: [made] } = await db.query(
        `INSERT INTO brands (organization_id, created_by${entries.map(([, c]) => `, ${c}`).join('')})
         VALUES ($1, $2${entries.map((_, i) => `, $${i + 3}`).join('')}) RETURNING *`,
        [w.id, userId, ...values],
    );
    await workspaces.log(db, w.id, userId, 'brand.create', { name: made.name });
    return present(made);
}

async function remove(userId, ws, brandId) {
    const w = await workspaces.access(userId, ws, 'write');
    const b = await row(w.id, brandId);
    await db.tx(async (c) => {
        // Its prompts and templates have no screen to be managed from once it is gone.
        await c.query('DELETE FROM brand_snippets WHERE brand_id = $1', [brandId]);
        // A post still pointing at it could never be saved again: the brand would be refused.
        await c.query('UPDATE posts SET brand_id = NULL WHERE brand_id = $1', [brandId]);
        await c.query('UPDATE uploads SET brand_id = NULL WHERE brand_id = $1', [brandId]);
        // Likewise a workflow step naming it: the editor would show "None" yet still send it.
        const { rows } = await c.query('SELECT id, definition FROM workflows WHERE organization_id = $1 AND deleted_at IS NULL FOR UPDATE', [w.id]);
        for (const f of rows) {
            const named = f.definition.steps.filter((step) => step.config?.brandId === brandId);
            if (!named.length) continue;
            for (const step of named) delete step.config.brandId;
            await c.query('UPDATE workflows SET definition = $2, revision = revision + 1, updated_at = now() WHERE id = $1', [f.id, JSON.stringify(f.definition)]);
        }
        await c.query('UPDATE brands SET deleted_at = now() WHERE id = $1', [brandId]);
        await workspaces.log(c, w.id, userId, 'brand.delete', { name: b.name });
    });
}

// What the brand adds to a generation prompt. Plain concatenation, shown to the customer before
// they generate: no model rewrites it.
function styleSuffix(b) {
    const parts = [];
    if (b.visual_style) parts.push(b.visual_style.trim().replace(/\.$/, ''));
    if (b.colors?.length) parts.push(`colour palette ${b.colors.map((c) => c.hex).join(', ')}`);
    return parts.join('. ');
}

async function applyToPrompt(userId, ws, brandId, prompt) {
    const w = await workspaces.access(userId, ws, 'read');
    const suffix = styleSuffix(await row(w.id, brandId));
    return { prompt: suffix ? `${prompt.trim().replace(/\.$/, '')}. ${suffix}.` : prompt, added: suffix };
}

// ---- reusable prompts and caption templates ------------------------------------------------

async function snippets(userId, ws, { kind = null, brandId = null } = {}) {
    const w = await workspaces.access(userId, ws, 'read');
    const { rows } = await db.query(
        `SELECT id, brand_id, kind, name, body, created_at FROM brand_snippets
         WHERE organization_id = $1 AND ($2::text IS NULL OR kind = $2) AND ($3::uuid IS NULL OR brand_id = $3 OR brand_id IS NULL) ORDER BY name LIMIT 500`,
        [w.id, kind, brandId],
    );
    return rows.map((r) => ({ id: r.id, brandId: r.brand_id, kind: r.kind, name: r.name, body: r.body, createdAt: r.created_at }));
}

async function addSnippet(userId, ws, { kind, name, body, brandId = null }) {
    const w = await workspaces.access(userId, ws, 'write');
    if (brandId) await row(w.id, brandId);
    await moderation.screenText(name, body);
    const { rows: [{ n }] } = await db.query('SELECT COUNT(*)::int AS n FROM brand_snippets WHERE organization_id = $1', [w.id]);
    if (n >= MAX_SNIPPETS) throw conflict('This workspace has reached its limit of saved prompts and templates.');
    const { rows: [s] } = await db.query(
        'INSERT INTO brand_snippets (organization_id, brand_id, kind, name, body, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
        [w.id, brandId, kind, name, body, userId],
    );
    return { id: s.id };
}

async function removeSnippet(userId, ws, snippetId) {
    const w = await workspaces.access(userId, ws, 'write');
    const { rowCount } = await db.query('DELETE FROM brand_snippets WHERE id = $1 AND organization_id = $2', [snippetId, w.id]);
    if (!rowCount) throw notFound('Not found.');
}

module.exports = { list, get, save, remove, row, applyToPrompt, styleSuffix, snippets, addSnippet, removeSnippet };
