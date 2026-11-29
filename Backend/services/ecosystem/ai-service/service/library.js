'use strict';
// Uploads, projects, favourites and output housekeeping.
const crypto = require('node:crypto');
const db = require('../db/pool');
const config = require('../config/appConfig');
const storage = require('./storage');
const { sniff, imageSize } = require('../utils/media');
const { badRequest, notFound, AppError } = require('../utils/errors');

const UPLOADABLE = new Set(['image', 'audio']);

async function upload(userId, buf, originalName) {
    if (!buf?.length) throw badRequest('The file is empty.');
    if (buf.length > config.storage.maxUploadBytes) throw badRequest(`Files must be under ${Math.floor(config.storage.maxUploadBytes / 1024 / 1024)} MB.`);
    const kind = sniff(buf);
    if (!kind || !UPLOADABLE.has(kind.kind)) throw badRequest('Upload a PNG, JPEG or WebP image, or an MP3, WAV, OGG or M4A audio file.');
    const size = kind.kind === 'image' ? imageSize(buf, kind.type) : null;
    if (kind.kind === 'image' && (!size || size.width < 64 || size.height < 64 || size.width > 8192 || size.height > 8192)) {
        throw badRequest('Images must be between 64 and 8192 pixels on each side.');
    }
    const { rows: [{ used }] } = await db.query("SELECT COALESCE(SUM(bytes), 0)::bigint AS used FROM uploads WHERE user_id = $1 AND created_at > now() - interval '30 days'", [userId]);
    if (used + buf.length > config.limits.uploadBytesPer30Days) {
        throw new AppError('STORAGE_QUOTA', 'You have reached your upload allowance for the last 30 days.', 413);
    }
    const id = crypto.randomUUID();
    const key = `uploads/${userId}/${id}.${kind.ext}`;
    await storage.put(key, buf, kind.type);
    let name = originalName ? String(originalName) : null;
    try { if (name) name = decodeURIComponent(name); } catch { /* keep as sent */ }
    name = name ? name.replace(/[^\w .()-]/g, '').slice(0, 120) || null : null;
    const { rows: [row] } = await db.query(
        `INSERT INTO uploads (id, user_id, storage_key, content_type, bytes, sha256, kind, width, height, original_name)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id, kind, content_type, bytes, width, height, original_name, created_at`,
        [id, userId, key, kind.type, buf.length, crypto.createHash('sha256').update(buf).digest('hex'), kind.kind, size?.width || null, size?.height || null, name],
    );
    return { ...presentUpload(row), url: await storage.signedUrl(key) };
}

const presentUpload = (r) => ({ id: r.id, kind: r.kind, contentType: r.content_type, bytes: r.bytes, width: r.width, height: r.height, name: r.original_name, createdAt: r.created_at });

async function listUploads(userId, kind) {
    const { rows } = await db.query(
        `SELECT id, kind, content_type, bytes, width, height, original_name, storage_key, created_at FROM uploads
         WHERE user_id = $1 AND ($2::text IS NULL OR kind = $2) ORDER BY created_at DESC LIMIT 50`,
        [userId, kind || null],
    );
    return Promise.all(rows.map(async (r) => ({ ...presentUpload(r), url: await storage.signedUrl(r.storage_key) })));
}

// ---- projects ---------------------------------------------------------------------------

async function listProjects(userId) {
    const { rows } = await db.query(
        `SELECT p.id, p.name, p.description, p.created_at, p.updated_at, COUNT(i.output_id)::int AS items
         FROM projects p LEFT JOIN project_items i ON i.project_id = p.id
         WHERE p.user_id = $1 AND p.deleted_at IS NULL GROUP BY p.id ORDER BY p.updated_at DESC`,
        [userId],
    );
    return rows.map((r) => ({ id: r.id, name: r.name, description: r.description, items: r.items, createdAt: r.created_at, updatedAt: r.updated_at }));
}

async function ownedProject(userId, projectId) {
    const { rows: [p] } = await db.query('SELECT * FROM projects WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL', [projectId, userId]);
    if (!p) throw notFound('Project not found.');
    return p;
}

async function createProject(userId, { name, description }) {
    const { rows: [p] } = await db.query('INSERT INTO projects (user_id, name, description) VALUES ($1, $2, $3) RETURNING id', [userId, name, description || null]);
    return getProject(userId, p.id);
}

async function updateProject(userId, projectId, { name, description }) {
    await ownedProject(userId, projectId);
    await db.query('UPDATE projects SET name = COALESCE($3, name), description = COALESCE($4, description), updated_at = now() WHERE id = $1 AND user_id = $2', [projectId, userId, name ?? null, description ?? null]);
    return getProject(userId, projectId);
}

async function deleteProject(userId, projectId) {
    await ownedProject(userId, projectId);
    await db.query('UPDATE projects SET deleted_at = now() WHERE id = $1', [projectId]);
}

async function getProject(userId, projectId) {
    const p = await ownedProject(userId, projectId);
    const { rows } = await db.query(
        `SELECT o.id, o.job_id, o.kind, o.storage_key, o.content_type, o.width, o.height, o.text_content, i.added_at, j.model_id, j.input
         FROM project_items i JOIN generation_outputs o ON o.id = i.output_id JOIN generation_jobs j ON j.id = o.job_id
         WHERE i.project_id = $1 AND o.deleted_at IS NULL ORDER BY i.added_at DESC LIMIT 200`,
        [projectId],
    );
    const items = await Promise.all(rows.map(async (r) => ({
        id: r.id, jobId: r.job_id, kind: r.kind, contentType: r.content_type, width: r.width, height: r.height, text: r.text_content,
        modelId: r.model_id, prompt: r.input?.params?.prompt || null, addedAt: r.added_at,
        url: r.storage_key ? await storage.signedUrl(r.storage_key) : null,
    })));
    return { id: p.id, name: p.name, description: p.description, createdAt: p.created_at, updatedAt: p.updated_at, items };
}

async function ownedOutput(userId, outputId) {
    const { rows: [o] } = await db.query('SELECT id FROM generation_outputs WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL', [outputId, userId]);
    if (!o) throw notFound('Output not found.');
}

async function addToProject(userId, projectId, outputId) {
    await ownedProject(userId, projectId);
    await ownedOutput(userId, outputId);
    await db.query('INSERT INTO project_items (project_id, output_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [projectId, outputId]);
    await db.query('UPDATE projects SET updated_at = now() WHERE id = $1', [projectId]);
}

async function removeFromProject(userId, projectId, outputId) {
    await ownedProject(userId, projectId);
    await db.query('DELETE FROM project_items WHERE project_id = $1 AND output_id = $2', [projectId, outputId]);
}

// ---- favourites & outputs ----------------------------------------------------------------

async function setFavorite(userId, outputId, on) {
    await ownedOutput(userId, outputId);
    if (on) await db.query('INSERT INTO favorites (user_id, output_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, outputId]);
    else await db.query('DELETE FROM favorites WHERE user_id = $1 AND output_id = $2', [userId, outputId]);
}

async function listFavorites(userId) {
    const { rows } = await db.query(
        `SELECT o.id, o.job_id, o.kind, o.storage_key, o.content_type, o.width, o.height, o.text_content, f.created_at, j.model_id, j.input
         FROM favorites f JOIN generation_outputs o ON o.id = f.output_id JOIN generation_jobs j ON j.id = o.job_id
         WHERE f.user_id = $1 AND o.deleted_at IS NULL ORDER BY f.created_at DESC LIMIT 200`,
        [userId],
    );
    return Promise.all(rows.map(async (r) => ({
        id: r.id, jobId: r.job_id, kind: r.kind, contentType: r.content_type, width: r.width, height: r.height, text: r.text_content,
        modelId: r.model_id, prompt: r.input?.params?.prompt || null, favoritedAt: r.created_at,
        url: r.storage_key ? await storage.signedUrl(r.storage_key) : null,
        downloadUrl: r.storage_key ? await storage.signedUrl(r.storage_key, { filename: `baalvion-${r.id.slice(0, 8)}.${r.storage_key.split('.').pop()}` }) : null,
    })));
}

async function favoriteIds(userId) {
    const { rows } = await db.query('SELECT output_id FROM favorites WHERE user_id = $1', [userId]);
    return rows.map((r) => r.output_id);
}

async function deleteOutput(userId, outputId) {
    await ownedOutput(userId, outputId);
    await db.query('UPDATE generation_outputs SET deleted_at = now() WHERE id = $1', [outputId]);
}

module.exports = {
    upload, listUploads, listProjects, createProject, updateProject, deleteProject, getProject, addToProject, removeFromProject,
    setFavorite, listFavorites, favoriteIds, deleteOutput,
};
