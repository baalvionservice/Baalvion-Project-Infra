'use strict';
// Projects, favourites and output housekeeping.
const db = require('../db/pool');
const storage = require('./storage');
const deletions = require('./deletions');
const workspaces = require('./workspaces');
const { notFound } = require('../utils/errors');

// ---- projects ---------------------------------------------------------------------------

// A project is its owner's, or shared with a team: members read it, editors add to it.
const visibleProjects = `p.deleted_at IS NULL AND ((p.user_id = $1 AND p.workspace_id IS NULL)
    OR p.workspace_id IN (SELECT organization_id FROM organization_members WHERE user_id = $1))`;

async function listProjects(userId) {
    const { rows } = await db.query(
        `SELECT p.id, p.name, p.description, p.created_at, p.updated_at, p.workspace_id, w.name AS workspace_name, COUNT(i.output_id)::int AS items
         FROM projects p LEFT JOIN project_items i ON i.project_id = p.id LEFT JOIN organizations w ON w.id = p.workspace_id
         WHERE ${visibleProjects} GROUP BY p.id, w.name ORDER BY p.updated_at DESC`,
        [userId],
    );
    return rows.map((r) => ({
        id: r.id, name: r.name, description: r.description, items: r.items, createdAt: r.created_at, updatedAt: r.updated_at,
        workspace: r.workspace_id ? { id: r.workspace_id, name: r.workspace_name } : null,
    }));
}

async function projectFor(userId, projectId, action) {
    const { rows: [p] } = await db.query(`SELECT p.* FROM projects p WHERE ${visibleProjects} AND p.id = $2`, [userId, projectId]);
    if (!p) throw notFound('Project not found.');
    if (p.workspace_id) await workspaces.access(userId, p.workspace_id, action);
    return p;
}

async function createProject(userId, { name, description, workspaceId }) {
    const w = workspaceId ? await workspaces.access(userId, workspaceId, 'write') : null;
    const { rows: [p] } = await db.query('INSERT INTO projects (user_id, name, description, workspace_id) VALUES ($1, $2, $3, $4) RETURNING id',
        [userId, name, description || null, w?.kind === 'team' ? w.id : null]);
    return getProject(userId, p.id);
}

async function updateProject(userId, projectId, { name, description }) {
    await projectFor(userId, projectId, 'write');
    await db.query('UPDATE projects SET name = COALESCE($2, name), description = COALESCE($3, description), updated_at = now() WHERE id = $1', [projectId, name ?? null, description ?? null]);
    return getProject(userId, projectId);
}

async function deleteProject(userId, projectId) {
    const p = await projectFor(userId, projectId, 'write');
    // In a team, only its author or someone who manages the team removes a project.
    if (p.workspace_id && p.user_id !== userId) await workspaces.access(userId, p.workspace_id, 'manage');
    await db.query('UPDATE projects SET deleted_at = now() WHERE id = $1', [projectId]);
}

async function getProject(userId, projectId) {
    const p = await projectFor(userId, projectId, 'read');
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
    // The same rules updateProject and deleteProject apply, so the page offers only what will work.
    const role = p.workspace_id ? (await workspaces.access(userId, p.workspace_id, 'read')).role : 'owner';
    const edit = workspaces.atLeast(role, 'editor');
    const can = { edit, delete: edit && (!p.workspace_id || p.user_id === userId || workspaces.atLeast(role, 'admin')) };
    return { id: p.id, name: p.name, description: p.description, can, workspaceId: p.workspace_id, createdAt: p.created_at, updatedAt: p.updated_at, items };
}

async function ownedOutput(userId, outputId) {
    const { rows: [o] } = await db.query('SELECT id FROM generation_outputs WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL', [outputId, userId]);
    if (!o) throw notFound('Output not found.');
}

async function addToProject(userId, projectId, outputId) {
    await projectFor(userId, projectId, 'write');
    await ownedOutput(userId, outputId);
    await db.query('INSERT INTO project_items (project_id, output_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [projectId, outputId]);
    await db.query('UPDATE projects SET updated_at = now() WHERE id = $1', [projectId]);
}

async function removeFromProject(userId, projectId, outputId) {
    await projectFor(userId, projectId, 'write');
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
    const sql = type === 'output'
        ? 'SELECT 1 FROM generation_outputs WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL'
        : `SELECT 1 FROM uploads WHERE id = $1 AND deleted_at IS NULL AND ((user_id = $2 AND workspace_id IS NULL)
             OR workspace_id IN (SELECT organization_id FROM organization_members WHERE user_id = $2))`;
    const { rows } = await db.query(sql, [id, userId]);
    return rows.length > 0;
}

// The listing goes and so does the file: the privacy policy promises the result is deleted.
async function deleteOutput(userId, outputId) {
    await ownedOutput(userId, outputId);
    const key = await db.tx(async (c) => {
        const { rows: [o] } = await c.query('SELECT storage_key FROM generation_outputs WHERE id = $1 FOR UPDATE', [outputId]);
        if (o.storage_key) await deletions.queue(c, o.storage_key);
        await c.query('UPDATE generation_outputs SET deleted_at = now(), storage_key = NULL, text_content = NULL WHERE id = $1', [outputId]);
        return o.storage_key;
    });
    await deletions.now([key]);
}

module.exports = {
    listProjects, createProject, updateProject, deleteProject, getProject, addToProject, removeFromProject,
    setFavorite, listFavorites, favoriteIds, deleteOutput, canSee,
};
