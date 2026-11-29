'use strict';
// Projects, favourites and output housekeeping.
const db = require('../db/pool');
const storage = require('./storage');
const { notFound } = require('../utils/errors');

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

// What a person may report: their own results and files.
async function canSee(userId, type, id) {
    const table = type === 'output' ? 'generation_outputs' : 'uploads';
    const { rows } = await db.query(`SELECT 1 FROM ${table} WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`, [id, userId]);
    return rows.length > 0;
}

async function deleteOutput(userId, outputId) {
    await ownedOutput(userId, outputId);
    await db.query('UPDATE generation_outputs SET deleted_at = now() WHERE id = $1', [outputId]);
}

module.exports = {
    listProjects, createProject, updateProject, deleteProject, getProject, addToProject, removeFromProject,
    setFavorite, listFavorites, favoriteIds, deleteOutput, canSee,
};
