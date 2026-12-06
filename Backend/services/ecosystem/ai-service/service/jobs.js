'use strict';
const db = require('../db/pool');
const config = require('../config/appConfig');
const catalog = require('../registry/catalog');
const store = require('../registry/store');
const providerStore = require('./providers');
const routing = require('./routing');
const selection = require('./selection');
const settings = require('./settings');
const wallet = require('./wallet');
const abuse = require('./abuse');
const storage = require('./storage');
const moderation = require('./moderation');
const workspaces = require('./workspaces');
const developer = require('./developer');
const { badRequest, notFound, conflict, unavailable, AppError } = require('../utils/errors');

const ACTIVE = ['queued', 'submitted', 'running'];
const MAX_IDEMPOTENCY_KEY = 200;

// Media params arrive as {type: 'upload'|'output', id}. Resolve each to a row the caller owns.
async function resolveMedia(userId, model, params) {
    const media = {};
    for (const spec of model.params.filter((p) => p.type === 'media')) {
        const ref = params[spec.name];
        if (!ref) continue;
        let row;
        if (ref.type === 'upload') {
            ({ rows: [row] } = await db.query(`SELECT id, storage_key, content_type, kind, width, height FROM uploads
                 WHERE id = $1 AND deleted_at IS NULL AND (expires_at IS NULL OR expires_at > now())
                   AND ((user_id = $2 AND workspace_id IS NULL) OR workspace_id IN
                        (SELECT organization_id FROM organization_members WHERE user_id = $2 AND role <> 'viewer'))`, [ref.id, userId]));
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
    for (const name of model.constraints.requiresDimensions || []) {
        if (!media[name]?.width || !media[name]?.height) throw badRequest('Could not read the dimensions of that image. Try a PNG, JPEG or WebP file.');
    }
    const max = model.constraints.maxInputMegapixels;
    if (max && media.image && (media.image.width * media.image.height) / 1e6 > max) {
        throw badRequest(`That image is too large for ${model.name}. Use one under ${max} megapixels.`);
    }
    return media;
}

const refsOf = (media) => Object.fromEntries(Object.entries(media).map(([k, v]) => [k, v.ref]));

const routeArgs = (userId, modelId, rawParams, { provider, strategy, channel }) => ({
    ref: modelId, providerPref: provider || null, strategy: strategy || null, channel, rawParams,
    resolveMedia: (model, params) => resolveMedia(userId, model, params),
});

async function estimate(actor, modelId, rawParams, opts = {}) {
    return routing.estimate(routeArgs(actor.userId, modelId, rawParams, { ...opts, channel: actor.via === 'api_key' ? 'api' : 'app' }));
}

const findByKey = async (userId, key) => (await db.query('SELECT * FROM generation_jobs WHERE user_id = $1 AND idempotency_key = $2', [userId, key])).rows[0] || null;

// modelId "auto" chooses among models for `task`; maxCredits caps what this request may reserve.
async function create(actor, { modelId, params: rawParams, provider = null, strategy = null, projectId = null, idempotencyKey = null, apiKeyId = null, task = null, mode = null, maxCredits = null, source = null, workspaceId = null, workflowRunId = null }) {
    if (!(await settings.get('generation_enabled'))) throw unavailable('Generation is paused for maintenance. Please try again shortly.', 'GENERATION_PAUSED');

    if (idempotencyKey && idempotencyKey.length > MAX_IDEMPOTENCY_KEY) {
        throw badRequest(`Idempotency-Key must be at most ${MAX_IDEMPOTENCY_KEY} characters.`);
    }
    if (idempotencyKey) {
        const existing = await findByKey(actor.userId, idempotencyKey);
        if (existing) return { job: existing, replayed: true };
    }

    await moderation.screenText(rawParams?.prompt, rawParams?.negative_prompt, rawParams?.text, rawParams?.system);
    const channel = actor.via === 'api_key' ? 'api' : 'app';
    if (modelId === 'auto' && !task) throw badRequest('Say which task you want done.', { task: ['Required with model "auto".'] });
    const { chosen, fallbacks, routing: route } = modelId === 'auto'
        ? await selection.choose(actor.userId, { task, mode, maxCredits, params: rawParams || {}, channel, resolveMedia: (m, p) => resolveMedia(actor.userId, m, p) })
        : await routing.choose(routeArgs(actor.userId, modelId, rawParams, { provider, strategy, channel }));
    if (maxCredits && chosen.quote.credits > maxCredits) {
        throw new AppError('OVER_BUDGET', `This costs ${chosen.quote.credits} credits, over your limit of ${maxCredits}.`, 400, { needed: chosen.quote.credits, maxCredits });
    }
    if (projectId) {
        const { rows } = await db.query(
            `SELECT 1 FROM projects WHERE id = $1 AND deleted_at IS NULL AND ((user_id = $2 AND workspace_id IS NULL)
                OR workspace_id IN (SELECT organization_id FROM organization_members WHERE user_id = $2 AND role <> 'viewer'))`,
            [projectId, actor.userId],
        );
        if (!rows.length) throw badRequest('Project not found.');
    }

    // In a team, the owner's credits pay and the member's limits apply.
    const member = workspaceId ? await workspaces.access(actor.userId, workspaceId, 'write') : null;
    const shared = member?.kind === 'team' ? member : null;
    const payer = shared ? shared.owner_id : actor.userId;

    const { model, quote: q } = chosen;
    const storedInput = {
        params: chosen.params,
        media: refsOf(chosen.media),
        fallbacks: fallbacks.map((c) => ({ modelId: c.model.id, params: c.params, media: refsOf(c.media), usdMicros: c.quote.usdMicros })),
    };

    try {
        const job = await db.tx(async (c) => {
            await abuse.lockActor(c, actor.userId);
            await wallet.lock(c, payer);
            const { rows: [{ n }] } = await c.query('SELECT COUNT(*)::int AS n FROM generation_jobs WHERE user_id = $1 AND status = ANY($2)', [actor.userId, ACTIVE]);
            if (n >= config.limits.maxActiveJobsPerUser) {
                throw Object.assign(new AppError('TOO_MANY_ACTIVE_JOBS', `You already have ${n} generations running. Wait for one to finish.`, 429),
                    { abuse: { kind: 'active_jobs_cap', detail: { limit: config.limits.maxActiveJobsPerUser } } });
            }
            await abuse.assertWithinGenerationLimits(c, actor.userId);
            if (shared) await workspaces.assertWithinLimits(c, shared, actor.userId, q.credits);
            if (apiKeyId) await developer.assertKeyBudget(c, apiKeyId, q.credits);
            const reservationId = await reserveFor(c, payer, q.credits, shared ? `${model.name} generation (team ${shared.name})` : `${model.name} generation`, shared);
            const { rows: [row] } = await c.query(
                `INSERT INTO generation_jobs
                    (user_id, api_key_id, project_id, model_id, category, task, status, input, provider, provider_model_id,
                     reservation_id, estimated_credits, estimated_cost_usd_micros, idempotency_key, channel, requested_model, routing, workspace_id, workflow_run_id)
                 VALUES ($1, $2, $3, $4, $5, $6, 'queued', $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18) RETURNING *`,
                [actor.userId, apiKeyId, projectId, model.id, model.media, model.task, JSON.stringify(storedInput), model.providerId, model.providerModelId,
                    reservationId, q.credits, q.usdMicros, idempotencyKey, channel, modelId, JSON.stringify(source ? { ...route, source } : route), shared?.id || null, workflowRunId],
            );
            return row;
        });
        return { job, replayed: false };
    } catch (err) {
        if (err.abuse) await abuse.recordOnce(`${err.abuse.kind}:${actor.userId}`, 600_000, err.abuse.kind, { userId: actor.userId, detail: err.abuse.detail }).catch(() => {});
        // Two identical requests raced past the replay check; return the winner.
        if (err.code === '23505' && idempotencyKey) {
            const existing = await findByKey(actor.userId, idempotencyKey);
            if (existing) return { job: existing, replayed: true };
        }
        throw err;
    }
}

async function reserveFor(client, payer, amount, reason, shared) {
    try {
        return (await wallet.reserve(client, { userId: payer, amount, reason })).reservationId;
    } catch (err) {
        // A member must not learn the owner's balance from the error.
        if (shared && shared.role !== 'owner' && err.code === 'INSUFFICIENT_CREDITS') {
            throw new AppError('TEAM_OUT_OF_CREDITS', 'The team does not have enough credits. Ask the owner to add more.', 402);
        }
        throw err;
    }
}

const TEST_BLOCKED = {
    provider_not_configured: 'Add this provider\'s credentials first.',
    testing_not_permitted: 'Allow internal testing for this provider first (Admin -> Providers). Test runs cost money.',
    no_adapter: 'This provider has no adapter.',
};

// A staff run that proves a model against the real provider before customers can use it. The
// provider bills us; no credits are taken from anyone.
async function createTest(actor, modelId, rawParams) {
    const model = await store.get(modelId);
    if (!model) throw notFound('Unknown model.');
    const reason = await catalog.unavailableReason(model, 'staff_test');
    if (reason) throw unavailable(TEST_BLOCKED[reason] || 'This model cannot be tested.', `MODEL_${reason.toUpperCase()}`);
    const params = catalog.parseParams(model, rawParams);
    const media = await resolveMedia(actor.userId, model, params);
    const q = await catalog.quote(model, params, media);
    const { rows: [job] } = await db.query(
        `INSERT INTO generation_jobs (user_id, model_id, category, task, status, input, provider, provider_model_id, estimated_credits,
                estimated_cost_usd_micros, channel, requested_model, routing)
         VALUES ($1, $2, $3, $4, 'queued', $5, $6, $7, $8, $9, 'staff_test', $2, '{"strategy":"explicit","reason":"staff verification"}') RETURNING *`,
        [actor.userId, model.id, model.media, model.task, JSON.stringify({ params, media: refsOf(media), fallbacks: [] }), model.providerId, model.providerModelId,
            q.credits || 1, q.usdMicros],
    );
    return job;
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
    const model = store.peek(job.model_id);
    const provider = providerStore.peek(job.provider);
    return {
        id: job.id,
        model: { id: job.model_id, name: model?.name || job.model_id },
        provider: { id: job.provider, name: provider?.name || job.provider },
        routing: { strategy: job.routing?.strategy || null, reason: job.routing?.reason || null, failedOver: Boolean(job.routing?.failedOver?.length) },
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

// present() reads names from the caches; fill them first.
const warm = () => Promise.all([store.all(), providerStore.all()]);

async function view(job, outputs) {
    await warm();
    return present(job, outputs);
}

async function get(userId, jobId) {
    const { rows: [job] } = await db.query('SELECT * FROM generation_jobs WHERE id = $1 AND user_id = $2', [jobId, userId]);
    if (!job) throw notFound('Generation not found.');
    const outs = await outputsFor([job.id]);
    return view(job, outs.get(job.id) || []);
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
    await warm();
    return {
        items: page.map((j) => present(j, outs.get(j.id) || [])),
        nextCursor: rows.length > page.length ? page[page.length - 1].created_at.toISOString() : null,
    };
}

// What this person typed before, newest first, without repeats. Prompts written by the writing
// tools and workflows are left out: nobody typed those.
async function recentPrompts(userId, { category = null, limit = 30 } = {}) {
    const { rows } = await db.query(
        `SELECT input->'params'->>'prompt' AS prompt, MAX(created_at) AS used_at FROM generation_jobs
         WHERE user_id = $1 AND ($2::text IS NULL OR category = $2) AND channel <> 'staff_test' AND routing->'source' IS NULL
           AND COALESCE(input->'params'->>'prompt', '') <> ''
         GROUP BY 1 ORDER BY used_at DESC LIMIT $3`,
        [userId, category, limit],
    );
    return rows.map((r) => ({ prompt: r.prompt, usedAt: r.used_at }));
}

// Only a job the provider has not started can be cancelled for a full refund.
async function cancel(userId, jobId) {
    const adapters = require('../providers');
    const { rows: [job] } = await db.query('SELECT * FROM generation_jobs WHERE id = $1 AND user_id = $2', [jobId, userId]);
    if (!job) throw notFound('Generation not found.');
    if (!ACTIVE.includes(job.status)) throw conflict('This generation has already finished.');
    if (job.status === 'running') throw conflict('This generation is already in progress and can no longer be cancelled.');
    if (job.status === 'submitted') {
        const provider = await providerStore.get(job.provider);
        const adapter = adapters.get(provider?.adapter);
        if (!adapter?.supportsCancel) throw conflict('This provider cannot cancel a generation once it has been submitted.');
        const { values } = await providerStore.credentials(job.provider);
        const s = await adapter.status(job, values);
        if (s.state !== 'queued') throw conflict('This generation is already in progress and can no longer be cancelled.');
        await adapter.cancel(job, values);
    }
    await db.tx(async (c) => {
        const { rows: [locked] } = await c.query('SELECT status, reservation_id, locked_until > now() AS held FROM generation_jobs WHERE id = $1 FOR UPDATE', [jobId]);
        if (!ACTIVE.includes(locked.status)) return;
        // A worker holding a queued job may be sending it to the provider right now. Refunding
        // here would leave the provider running work nobody pays for.
        if (job.status === 'queued' && (locked.status !== 'queued' || locked.held)) {
            throw conflict('This generation is just starting. Try cancelling again in a moment.', 'JOB_STARTING');
        }
        await c.query("UPDATE generation_jobs SET status = 'canceled', completed_at = now(), updated_at = now(), charged_credits = 0 WHERE id = $1", [jobId]);
        if (locked.reservation_id) await wallet.release(c, locked.reservation_id, 'Generation cancelled');
    });
    return get(userId, jobId);
}

module.exports = { recentPrompts, create, createTest, estimate, get, list, cancel, present, view, outputsFor, resolveMedia, ACTIVE };
