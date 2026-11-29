'use strict';
// The content library: a workspace's files, in folders. A personal workspace's library is the
// person's own uploads, so nothing uploaded before workspaces existed is lost.
const crypto = require('node:crypto');
const db = require('../db/pool');
const storage = require('./storage');
const files = require('./files');
const deletions = require('./deletions');
const workspaces = require('./workspaces');
const { badRequest, notFound, conflict, AppError } = require('../utils/errors');

// WHERE fragment and its arguments selecting one workspace's files, aliased u.
const scope = (w, userId, n = 1) => (w.kind === 'personal'
    ? { sql: `(u.user_id = $${n} AND u.workspace_id IS NULL)`, arg: userId }
    : { sql: `u.workspace_id = $${n}`, arg: w.id });
const LIVE = 'u.deleted_at IS NULL AND (u.expires_at IS NULL OR u.expires_at > now())';

async function present(r) {
    return { ...(await files.present(r)), folderId: r.folder_id, brandId: r.brand_id };
}

async function list(userId, ws, { kind = null, folderId = null, brandId = null, q = null, limit = 60, before = null } = {}) {
    const w = await workspaces.access(userId, ws, 'read');
    const s = scope(w, userId);
    const { rows } = await db.query(
        `SELECT u.* FROM uploads u WHERE ${s.sql} AND ${LIVE}
           AND ($2::text IS NULL OR u.kind = $2) AND ($3::uuid IS NULL OR u.folder_id = $3) AND ($4::uuid IS NULL OR u.brand_id = $4)
           AND ($5::text IS NULL OR COALESCE(u.title, u.original_name, '') ILIKE '%' || $5 || '%')
           AND ($6::timestamptz IS NULL OR u.created_at < $6)
         ORDER BY u.created_at DESC LIMIT $7`,
        [s.arg, kind, folderId, brandId, q, before, limit + 1],
    );
    const page = rows.slice(0, limit);
    return { items: await Promise.all(page.map(present)), nextCursor: rows.length > limit ? page[page.length - 1].created_at.toISOString() : null };
}

async function fileRow(w, userId, id) {
    const s = scope(w, userId, 2);
    const { rows: [r] } = await db.query(`SELECT u.* FROM uploads u WHERE u.id = $1 AND ${s.sql} AND ${LIVE}`, [id, s.arg]);
    if (!r) throw notFound('File not found.');
    return r;
}

async function assertPlace(w, { folderId, brandId }) {
    if (folderId) {
        const { rows } = await db.query('SELECT 1 FROM content_folders WHERE id = $1 AND organization_id = $2', [folderId, w.id]);
        if (!rows.length) throw badRequest('Folder not found.');
    }
    if (brandId) {
        const { rows } = await db.query('SELECT 1 FROM brands WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL', [brandId, w.id]);
        if (!rows.length) throw badRequest('Brand not found.');
    }
}

const placement = (w, { folderId = null, brandId = null }) => ({ workspace_id: w.kind === 'personal' ? null : w.id, folder_id: folderId, brand_id: brandId });

async function upload(userId, ws, req, where) {
    const w = await workspaces.access(userId, ws, 'write');
    await assertPlace(w, where);
    const made = await files.upload(userId, req, { extra: placement(w, where) });
    return { ...made, folderId: where.folderId || null, brandId: where.brandId || null };
}

// Copies a generation result into the library, so it stays when the history entry is deleted.
async function saveOutput(userId, ws, outputId, where = {}) {
    const w = await workspaces.access(userId, ws, 'write');
    await assertPlace(w, where);
    const { rows: [o] } = await db.query(
        `SELECT o.*, j.input->'params'->>'prompt' AS prompt FROM generation_outputs o JOIN generation_jobs j ON j.id = o.job_id
         WHERE o.id = $1 AND o.user_id = $2 AND o.deleted_at IS NULL AND o.storage_key IS NOT NULL`,
        [outputId, userId],
    );
    if (!o || !['image', 'video', 'audio'].includes(o.kind)) throw notFound('That result cannot be saved to the library.');
    const key = `uploads/${userId}/${crypto.randomUUID()}.${o.storage_key.split('.').pop()}`;
    await storage.copy(o.storage_key, key);
    const extra = placement(w, where);
    const { rows: [r] } = await db.query(
        `INSERT INTO uploads (user_id, storage_key, content_type, bytes, sha256, kind, width, height, source, title, workspace_id, folder_id, brand_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'generated', $9, $10, $11, $12) RETURNING *`,
        [userId, key, o.content_type, o.bytes || 0, `output:${o.id}`, o.kind, o.width, o.height, o.prompt ? o.prompt.slice(0, 120) : null, extra.workspace_id, extra.folder_id, extra.brand_id],
    );
    return present(r);
}

async function update(userId, ws, id, { title, folderId, brandId }) {
    const w = await workspaces.access(userId, ws, 'write');
    await fileRow(w, userId, id);
    await assertPlace(w, { folderId, brandId });
    await db.query(
        `UPDATE uploads SET title = CASE WHEN $2 THEN $3 ELSE title END, folder_id = CASE WHEN $4 THEN $5::uuid ELSE folder_id END,
            brand_id = CASE WHEN $6 THEN $7::uuid ELSE brand_id END WHERE id = $1`,
        [id, title !== undefined, title || null, folderId !== undefined, folderId || null, brandId !== undefined, brandId || null],
    );
    return present(await fileRow(w, userId, id));
}

async function remove(userId, ws, id) {
    const w = await workspaces.access(userId, ws, 'write');
    await fileRow(w, userId, id);
    await deletions.now([await db.tx((c) => files.discard(c, id))]);
}

async function folders(userId, ws) {
    const w = await workspaces.access(userId, ws, 'read');
    const s = scope(w, userId, 2);
    const { rows } = await db.query(
        `SELECT f.id, f.name, (SELECT COUNT(*)::int FROM uploads u WHERE u.folder_id = f.id AND ${s.sql} AND ${LIVE}) AS files
         FROM content_folders f WHERE f.organization_id = $1 ORDER BY f.name`,
        [w.id, s.arg],
    );
    return rows;
}

async function createFolder(userId, ws, name) {
    const w = await workspaces.access(userId, ws, 'write');
    try {
        const { rows: [f] } = await db.query('INSERT INTO content_folders (organization_id, name, created_by) VALUES ($1, $2, $3) RETURNING id, name', [w.id, name, userId]);
        return { ...f, files: 0 };
    } catch (err) {
        if (err.code === '23505') throw conflict('A folder with that name already exists.');
        throw err;
    }
}

// Files in a deleted folder stay in the library.
async function removeFolder(userId, ws, folderId) {
    const w = await workspaces.access(userId, ws, 'write');
    const { rowCount } = await db.query('DELETE FROM content_folders WHERE id = $1 AND organization_id = $2', [folderId, w.id]);
    if (!rowCount) throw new AppError('NOT_FOUND', 'Folder not found.', 404);
}

module.exports = { list, upload, saveOutput, update, remove, folders, createFolder, removeFolder, fileRow, scope };
