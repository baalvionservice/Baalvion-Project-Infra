'use strict';
const db = require('../db/pool');
const config = require('../config/appConfig');
const catalog = require('../registry/catalog');
const settings = require('./settings');
const wallet = require('./wallet');
const storage = require('./storage');
const { badRequest, notFound, conflict, unavailable, AppError } = require('../utils/errors');

const ACTIVE = ['queued', 'submitted', 'running'];

// Media params arrive as {type: 'upload'|'output', id}. Resolve each to a row the caller owns.
async function resolveMedia(userId, model, params) {
    const media = {};
    for (const spec of model.params.filter((p) => p.type === 'media')) {
        const ref = params[spec.name];
        if (!ref) continue;
        let row;
        if (ref.type === 'upload') {
            ({ rows: [row] } = await db.query('SELECT id, storage_key, content_type, kind, width, height FROM uploads WHERE id = $1 AND user_id = $2', [ref.id, userId]));
        } else {
            ({ rows: [row] } = await db.query(
                'SELECT id, storage_key, content_type, kind, width, height FROM generation_outputs WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL',
                [ref.id, userId],
            ));
        }
        if (!row) throw badRequest(`${spec.label}: file not found.`, { [spec.name]: ['File not found.'] });
        if (row.kind !== spec.media) throw badRequest(`${spec.label} must be ${spec.media === 'image' ? 'an image' : `an ${spec.media} file`}.`, { [spec.name]: ['Wrong file type.'] });
        media[spec.name] = { ref, key: row.storage_key, contentType: row.content_type, width: row.width, height: row.height };
    }
    for (const name of model.requiresDimensions || []) {
        if (!media[name]?.width || !media[name]?.height) throw badRequest('Could not read the dimensions of that image. Try a PNG, JPEG or WebP file.');
    }
    if (model.maxInputMegapixels && media.image && (media.image.width * media.image.height) / 1e6 > model.maxInputMegapixels) {
        throw badRequest(`That image is too large for ${model.name}. Use one under ${model.maxInputMegapixels} megapixels.`);
    }
    return media;
}

async function prepare(userId, modelId, rawParams) {
    const model = catalog.get(modelId);
    if (!model) throw notFound('Unknown model.');
    const params = catalog.parseParams(model, rawParams);
    const media = await resolveMedia(userId, model, params);
    const q = await catalog.quote(modelId, params, media);
    return { model, params, media, quote: q };
}

async function estimate(userId, modelId, rawParams) {
    const { quote: q } = await prepare(userId, modelId, rawParams);
    return { credits: q.credits, available: q.description.available, unavailableReason: q.description.unavailableReason };
}

async function create(actor, { modelId, params: rawParams, projectId = null, idempotencyKey = null, apiKeyId = null }) {
    if (!(await settings.get('generation_enabled'))) throw unavailable('Generation is paused for maintenance. Please try again shortly.', 'GENERATION_PAUSED');

    if (idempotencyKey) {
        const { rows: [existing] } = await db.query('SELECT * FROM generation_jobs WHERE user_id = $1 AND idempotency_key = $2', [actor.userId, idempotencyKey]);
        if (existing) return { job: existing, replayed: true };
    }

    const { model, params, media, quote: q } = await prepare(actor.userId, modelId, rawParams);
    if (!q.description.available) {
        throw unavailable(
            q.description.unavailableReason === 'provider_not_configured'
                ? 'This model is not connected yet.'
                : 'This model is not available right now.',
            `MODEL_${q.description.unavailableReason.toUpperCase()}`,
        );
    }
    if (projectId) {
        const { rows } = await db.query('SELECT 1 FROM projects WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL', [projectId, actor.userId]);
        if (!rows.length) throw badRequest('Project not found.');
    }

    const storedInput = { params, media: Object.fromEntries(Object.entries(media).map(([k, v]) => [k, v.ref])) };

    try {
        const job = await db.tx(async (c) => {
            await wallet.lock(c, actor.userId);
            const { rows: [{ n }] } = await c.query(
                'SELECT COUNT(*)::int AS n FROM generation_jobs WHERE user_id = $1 AND status = ANY($2)',
                [actor.userId, ACTIVE],
            );
            if (n >= config.limits.maxActiveJobsPerUser) {
                throw new AppError('TOO_MANY_ACTIVE_JOBS', `You already have ${n} generations running. Wait for one to finish.`, 429);
            }
            const { reservationId } = await wallet.reserve(c, { userId: actor.userId, amount: q.credits, reason: `${model.name} generation` });
            const { rows: [row] } = await c.query(
                `INSERT INTO generation_jobs
                    (user_id, api_key_id, project_id, model_id, category, task, status, input, provider, provider_model_id,
                     reservation_id, estimated_credits, estimated_cost_usd_micros, idempotency_key)
                 VALUES ($1, $2, $3, $4, $5, $6, 'queued', $7, $8, $9, $10, $11, $12, $13) RETURNING *`,
                [actor.userId, apiKeyId, projectId, model.id, model.category, model.task, JSON.stringify(storedInput),
                    model.provider, model.endpoint, reservationId, q.credits, q.usdMicros, idempotencyKey],
            );
            return row;
        });
        return { job, replayed: false };
    } catch (err) {
        // Two identical requests raced past the replay check; return the winner.
        if (err.code === '23505' && idempotencyKey) {
            const { rows: [existing] } = await db.query('SELECT * FROM generation_jobs WHERE user_id = $1 AND idempotency_key = $2', [actor.userId, idempotencyKey]);
            if (existing) return { job: existing, replayed: true };
        }
        throw err;
    }
}

async function outputsFor(jobIds, { signed = true } = {}) {
    if (!jobIds.length) return new Map();
    const { rows } = await db.query(
        `SELECT id, job_id, position, kind, storage_key, content_type, bytes, width, height, text_content, created_at
         FROM generation_outputs WHERE job_id = ANY($1) AND deleted_at IS NULL ORDER BY job_id, position`,
        [jobIds],
    );
    const map = new Map();
    for (const r of rows) {
        const out = {
            id: r.id, kind: r.kind, contentType: r.content_type, bytes: r.bytes, width: r.width, height: r.height,
            text: r.text_content, createdAt: r.created_at,
        };
        if (signed && r.storage_key) {
            out.url = await storage.signedUrl(r.storage_key);
            out.downloadUrl = await storage.signedUrl(r.storage_key, { filename: `baalvion-${r.id.slice(0, 8)}.${r.storage_key.split('.').pop()}` });
        }
        if (!map.has(r.job_id)) map.set(r.job_id, []);
        map.get(r.job_id).push(out);
    }
    return map;
}

function present(job, outputs = []) {
    const model = catalog.get(job.model_id);
    return {
        id: job.id,
        model: { id: job.model_id, name: model?.name || job.model_id },
        category: job.category,
        task: job.task,
        status: job.status,
        params: job.input?.params || {},
        projectId: job.project_id,
        estimatedCredits: job.estimated_credits,
        chargedCredits: job.charged_credits,
        error: job.status === 'failed' ? { code: job.error_code, message: job.error_message } : null,
        typicalSeconds: model?.typicalSeconds || null,
        createdAt: job.created_at,
        submittedAt: job.submitted_at,
        completedAt: job.completed_at,
        outputs,
    };
}

async function get(userId, jobId) {
    const { rows: [job] } = await db.query('SELECT * FROM generation_jobs WHERE id = $1 AND user_id = $2', [jobId, userId]);
    if (!job) throw notFound('Generation not found.');
    const outs = await outputsFor([job.id]);
    return present(job, outs.get(job.id) || []);
}

async function list(userId, { category, status, projectId, limit = 24, before } = {}) {
    const where = ['j.user_id = $1'];
    const args = [userId];
    if (category) { args.push(category); where.push(`j.category = $${args.length}`); }
    if (status) { args.push(status); where.push(`j.status = $${args.length}`); }
    if (projectId) { args.push(projectId); where.push(`j.project_id = $${args.length}`); }
    if (before) { args.push(before); where.push(`j.created_at < $${args.length}`); }
    args.push(Math.min(limit, config.limits.maxPageSize) + 1);
    const { rows } = await db.query(`SELECT j.* FROM generation_jobs j WHERE ${where.join(' AND ')} ORDER BY j.created_at DESC LIMIT $${args.length}`, args);
    const page = rows.slice(0, args[args.length - 1] - 1);
    const outs = await outputsFor(page.map((j) => j.id));
    return {
        items: page.map((j) => present(j, outs.get(j.id) || [])),
        nextCursor: rows.length > page.length ? page[page.length - 1].created_at.toISOString() : null,
    };
}

// Only a job the provider has not started can be cancelled for a full refund.
async function cancel(userId, jobId) {
    const providers = require('../providers');
    const { rows: [job] } = await db.query('SELECT * FROM generation_jobs WHERE id = $1 AND user_id = $2', [jobId, userId]);
    if (!job) throw notFound('Generation not found.');
    if (!ACTIVE.includes(job.status)) throw conflict('This generation has already finished.');
    if (job.status === 'running') throw conflict('This generation is already in progress and can no longer be cancelled.');
    if (job.status === 'submitted') {
        const adapter = providers.get(job.provider);
        const s = await adapter.status(job);
        if (s.state !== 'queued') throw conflict('This generation is already in progress and can no longer be cancelled.');
        await adapter.cancel(job);
    }
    await db.tx(async (c) => {
        const { rows: [locked] } = await c.query('SELECT status, reservation_id FROM generation_jobs WHERE id = $1 FOR UPDATE', [jobId]);
        if (!ACTIVE.includes(locked.status)) return;
        await c.query("UPDATE generation_jobs SET status = 'canceled', completed_at = now(), updated_at = now(), charged_credits = 0 WHERE id = $1", [jobId]);
        if (locked.reservation_id) await wallet.release(c, locked.reservation_id, 'Generation cancelled');
    });
    return get(userId, jobId);
}

module.exports = { create, estimate, get, list, cancel, present, outputsFor, ACTIVE };
