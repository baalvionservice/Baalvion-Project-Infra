'use strict';
// Saved workflows and their runs. The worker moves a run one step at a time; generation goes
// through the same jobs.create as everything else, so pricing, limits, refunds and permissions
// are identical, and each attempt has an idempotency key so a step is never charged twice.
const db = require('../db/pool');
const config = require('../config/appConfig');
const store = require('../registry/store');
const catalog = require('../registry/catalog');
const providers = require('./providers');
const jobs = require('./jobs');
const posts = require('./posts');
const content = require('./content');
const workspaces = require('./workspaces');
const video = require('./video');
const copy = require('./copy');
const { validate, render, holds } = require('../workflows/definition');
const { TEMPLATES } = require('../workflows/templates');
const { badRequest, notFound, conflict, unavailable, AppError } = require('../utils/errors');

const MAX_WORKFLOWS = 100;
const MAX_ACTIVE_RUNS = 5;
const LEASE_SEC = 120;
const POLL_MS = 3000;

// A workflow may be saved while its models are switched off; running it is what needs them on.
const allModels = async () => [...(await store.all()).values()];
const enabledModels = async () => (await allModels()).filter((m) => m.enabled);

// Brands, queues and the like named inside a definition must belong to this workspace.
async function assertReferences(w, def) {
    for (const s of def.steps) {
        const { brandId, queueId, accounts } = s.config;
        for (const id of accounts || []) {
            if (!(await db.query('SELECT 1 FROM social_profiles WHERE id = $1 AND organization_id = $2', [id, w.id])).rows.length) throw badRequest('A step names an account that is not in this workspace.');
        }
        if (brandId && !(await db.query('SELECT 1 FROM brands WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL', [brandId, w.id])).rows.length) {
            throw badRequest('A step names a brand that is not in this workspace.');
        }
        if (s.type === 'queue_post' && !(await db.query('SELECT 1 FROM publishing_queues WHERE id = $1 AND organization_id = $2', [queueId, w.id])).rows.length) {
            throw badRequest('A step names a queue that is not in this workspace.');
        }
    }
}

const present = (r) => ({ id: r.id, name: r.name, description: r.description, definition: r.definition, revision: r.revision, createdAt: r.created_at, updatedAt: r.updated_at });

async function row(workspaceId, id) {
    const { rows: [w] } = await db.query('SELECT * FROM workflows WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL', [id, workspaceId]);
    if (!w) throw notFound('Workflow not found.');
    return w;
}

async function list(userId, ws) {
    const w = await workspaces.access(userId, ws, 'read');
    const { rows } = await db.query(
        `SELECT f.*, (SELECT COUNT(*)::int FROM workflow_runs r WHERE r.workflow_id = f.id) AS runs
         FROM workflows f WHERE f.organization_id = $1 AND f.deleted_at IS NULL ORDER BY f.updated_at DESC`,
        [w.id],
    );
    return rows.map((r) => ({ ...present(r), runs: r.runs }));
}

const get = async (userId, ws, id) => present(await row((await workspaces.access(userId, ws, 'read')).id, id));

async function save(userId, ws, id, { name, description, definition, revision }) {
    const w = await workspaces.access(userId, ws, 'write');
    const def = definition ? validate(definition, { models: await allModels() }) : null;
    if (def) await assertReferences(w, def);
    if (id) {
        await row(w.id, id);
        const { rowCount } = await db.query(
            `UPDATE workflows SET name = COALESCE($3, name), description = COALESCE($4, description), definition = COALESCE($5, definition),
                revision = revision + 1, updated_by = $6, updated_at = now() WHERE id = $1 AND ($2::int IS NULL OR revision = $2)`,
            [id, revision ?? null, name ?? null, description ?? null, def ? JSON.stringify(def) : null, userId],
        );
        if (!rowCount) throw conflict('Someone else changed this workflow. Reload it before saving.', 'STALE_REVISION');
        return present(await row(w.id, id));
    }
    if (!def) throw badRequest('A workflow needs steps.');
    const { rows: [{ n }] } = await db.query('SELECT COUNT(*)::int AS n FROM workflows WHERE organization_id = $1 AND deleted_at IS NULL', [w.id]);
    if (n >= MAX_WORKFLOWS) throw conflict(`A workspace can hold ${MAX_WORKFLOWS} workflows.`);
    const { rows: [made] } = await db.query(
        'INSERT INTO workflows (organization_id, name, description, definition, created_by, updated_by) VALUES ($1, $2, $3, $4, $5, $5) RETURNING *',
        [w.id, name, description || null, JSON.stringify(def), userId],
    );
    await workspaces.log(db, w.id, userId, 'workflow.create', { name });
    return present(made);
}

async function remove(userId, ws, id) {
    const w = await workspaces.access(userId, ws, 'write');
    const f = await row(w.id, id);
    await db.query('UPDATE workflows SET deleted_at = now() WHERE id = $1', [id]);
    await workspaces.log(db, w.id, userId, 'workflow.delete', { name: f.name });
}

// ---- cost and readiness --------------------------------------------------------------------

// The models a generate step could end up using.
async function candidates(step) {
    const models = await enabledModels();
    const c = step.config;
    if (step.type === 'write') return models.filter((m) => (!c.model || c.model === 'auto' ? m.task === 'text_generation' : m.id === c.model));
    if (c.model === 'auto') return models.filter((m) => m.task === c.task);
    return models.filter((m) => m.id === c.model || m.family === c.model);
}

// An estimate from listed prices at default settings. The exact quote is reserved when the step
// runs, when the real input files are known.
async function estimate(definition) {
    const def = validate(definition, { models: await allModels() });
    const steps = [];
    for (const s of def.steps.filter((x) => x.type === 'generate' || x.type === 'write')) {
        const usable = await candidates(s);
        const prices = [];
        let ready = false;
        for (const m of usable) {
            const defaults = Object.fromEntries(m.params.filter((p) => p.default !== undefined).map((p) => [p.name, p.default]));
            // Per-character prices depend on the text, which we only have the template for.
            const q = await catalog.quote(m, { ...defaults, ...(s.config.params || {}), prompt: s.config.prompt || s.config.input || '' }, {});
            if (q.credits !== null) prices.push(q.credits);
            if (!(await catalog.unavailableReason(m, 'app')) && !providers.circuitOpen(await providers.get(m.providerId))) ready = true;
        }
        // A conditional step might not run at all.
        steps.push({ key: s.key, name: s.name, minCredits: prices.length ? (s.when ? 0 : Math.min(...prices)) : null, maxCredits: prices.length ? Math.max(...prices) : null, ready });
    }
    const priced = steps.filter((s) => s.minCredits !== null);
    return {
        steps,
        minCredits: priced.reduce((n, s) => n + s.minCredits, 0),
        maxCredits: priced.reduce((n, s) => n + s.maxCredits, 0),
        complete: priced.length === steps.length,
        canRun: steps.every((s) => s.ready),
        note: 'Estimated from listed prices. Failed steps are refunded.',
    };
}

// ---- runs ----------------------------------------------------------------------------------

// Every input is checked before anything is spent.
async function checkInputs(w, userId, def, given) {
    const out = {};
    for (const i of def.inputs) {
        const value = given?.[i.key];
        if (i.type === 'text') {
            if (typeof value !== 'string' || !value.trim()) throw badRequest(`${i.label} is required.`, { [i.key]: ['Required.'] });
            out[i.key] = value.trim().slice(0, 5000);
        } else {
            if (!value) throw badRequest(`${i.label} is required.`, { [i.key]: ['Required.'] });
            const file = await content.fileRow(w, userId, value);
            if (file.kind !== i.type) throw badRequest(`${i.label} must be ${i.type === 'image' ? 'an image' : `${i.type === 'audio' ? 'an audio' : 'a video'} file`}.`);
            out[i.key] = file.id;
        }
    }
    return out;
}

async function start(userId, ws, workflowId, { inputs, maxCredits = null, apiKeyId = null }) {
    const w = await workspaces.access(userId, ws, 'write');
    const f = await row(w.id, workflowId);
    const def = validate(f.definition, { models: await allModels() });
    await assertReferences(w, def);
    const clean = await checkInputs(w, userId, def, inputs);
    const cost = await estimate(def);
    if (!cost.canRun) throw unavailable(`These steps need a model that is not connected yet: ${cost.steps.filter((s) => !s.ready).map((s) => s.name).join(', ')}.`, 'WORKFLOW_NOT_READY');
    if (maxCredits !== null && cost.minCredits > maxCredits) {
        throw new AppError('OVER_BUDGET', `This needs at least ${cost.minCredits} credits, over your limit of ${maxCredits}.`, 400);
    }
    const runId = await db.tx(async (c) => {
        await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`runs:${userId}`]);
        const { rows: [{ n }] } = await c.query("SELECT COUNT(*)::int AS n FROM workflow_runs WHERE started_by = $1 AND status = 'running'", [userId]);
        if (n >= MAX_ACTIVE_RUNS) throw new AppError('TOO_MANY_RUNS', `You already have ${n} workflows running.`, 429);
        const { rows: [r] } = await c.query(
            'INSERT INTO workflow_runs (workflow_id, organization_id, name, definition, inputs, max_credits, started_by, api_key_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id',
            [f.id, w.id, f.name, JSON.stringify(def), JSON.stringify(clean), maxCredits, userId, apiKeyId],
        );
        for (const [i, s] of def.steps.entries()) {
            await c.query('INSERT INTO workflow_run_steps (run_id, position, step_key, type, name) VALUES ($1, $2, $3, $4, $5)', [r.id, i, s.key, s.type, s.name]);
        }
        await workspaces.log(c, w.id, userId, 'workflow.run', { name: f.name, runId: r.id });
        return r.id;
    });
    return getRun(userId, w.id, runId);
}

const spent = async (runId) => (await db.query(
    `SELECT COALESCE(SUM(CASE WHEN j.status IN ('queued','submitted','running') THEN j.estimated_credits ELSE COALESCE(j.charged_credits, 0) END), 0)::int AS n
     FROM generation_jobs j WHERE j.workflow_run_id = $1`,
    [runId],
)).rows[0].n;

async function presentRun(r, withSteps = true) {
    const out = {
        id: r.id, workflowId: r.workflow_id, name: r.name, status: r.status, currentStep: r.current_step, maxCredits: r.max_credits,
        createdAt: r.created_at, finishedAt: r.finished_at, spentCredits: await spent(r.id),
    };
    if (!withSteps) return out;
    const { rows } = await db.query('SELECT * FROM workflow_run_steps WHERE run_id = $1 ORDER BY position', [r.id]);
    const outputIds = rows.flatMap((s) => (s.output?.files || []).filter((x) => x.type === 'output').map((x) => x.jobId));
    const outputs = await jobs.outputsFor(outputIds);
    // A cancelled run leaves its current step as it was. Nothing is waiting or working on it any more.
    const stepStatus = (s) => (r.status === 'canceled' && (s.status === 'waiting' || s.status === 'running') ? 'pending' : s.status);
    out.steps = rows.map((s) => ({
        position: s.position, key: s.step_key, type: s.type, name: s.name, status: stepStatus(s), attempt: s.attempt, jobId: s.job_id,
        message: s.type === 'approval' ? r.definition.steps[s.position]?.config.message : undefined,
        text: s.output?.text ?? null,
        postId: s.output?.postId ?? null,
        previews: s.output?.files?.[0]?.jobId ? outputs.get(s.output.files[0].jobId) || [] : [],
        error: s.error ? { code: s.error_code, message: s.error } : null,
        startedAt: s.started_at, finishedAt: s.finished_at,
    }));
    return out;
}

async function runRow(workspaceId, runId) {
    const { rows: [r] } = await db.query('SELECT * FROM workflow_runs WHERE id = $1 AND organization_id = $2', [runId, workspaceId]);
    if (!r) throw notFound('Run not found.');
    return r;
}

const getRun = async (userId, ws, runId) => presentRun(await runRow((await workspaces.access(userId, ws, 'read')).id, runId));

async function runs(userId, ws, { workflowId = null, limit = 30 } = {}) {
    const w = await workspaces.access(userId, ws, 'read');
    const { rows } = await db.query(
        'SELECT * FROM workflow_runs WHERE organization_id = $1 AND ($2::uuid IS NULL OR workflow_id = $2) ORDER BY created_at DESC LIMIT $3',
        [w.id, workflowId, limit],
    );
    return Promise.all(rows.map((r) => presentRun(r, false)));
}

async function approve(userId, ws, runId, approved) {
    const w = await workspaces.access(userId, ws, 'write');
    await db.tx(async (c) => {
        const { rows: [r] } = await c.query('SELECT * FROM workflow_runs WHERE id = $1 AND organization_id = $2 FOR UPDATE', [runId, w.id]);
        if (!r) throw notFound('Run not found.');
        if (r.status !== 'waiting_approval') throw conflict('This run is not waiting for approval.');
        if (approved) {
            await c.query("UPDATE workflow_run_steps SET status = 'succeeded', finished_at = now() WHERE run_id = $1 AND position = $2", [r.id, r.current_step]);
            await advanceTo(c, r, r.current_step + 1);
        } else {
            await c.query("UPDATE workflow_run_steps SET status = 'failed', error_code = 'REJECTED', error = 'Not approved.', finished_at = now() WHERE run_id = $1 AND position = $2", [r.id, r.current_step]);
            await c.query("UPDATE workflow_runs SET status = 'canceled', finished_at = now(), updated_at = now() WHERE id = $1", [r.id]);
        }
        await workspaces.log(c, w.id, userId, approved ? 'workflow.approve' : 'workflow.reject', { runId });
    });
    return getRun(userId, w.id, runId);
}

// Runs the failed step again as a new attempt. Earlier results, and their charges, stay.
async function retry(userId, ws, runId) {
    const w = await workspaces.access(userId, ws, 'write');
    const r = await runRow(w.id, runId);
    if (r.status !== 'failed') throw conflict('Only a failed run can be retried.');
    if (r.started_by !== userId) throw conflict('Only the person who started a run can retry it, because it spends their allowance.');
    await db.tx(async (c) => {
        await c.query("UPDATE workflow_run_steps SET status = 'pending', attempt = attempt + 1, job_id = NULL, task_id = NULL, error = NULL, error_code = NULL, output = NULL, finished_at = NULL WHERE run_id = $1 AND status = 'failed'", [r.id]);
        await c.query("UPDATE workflow_runs SET status = 'running', finished_at = NULL, next_check_at = now(), locked_until = NULL, updated_at = now() WHERE id = $1", [r.id]);
    });
    return getRun(userId, w.id, runId);
}

async function cancel(userId, ws, runId) {
    const w = await workspaces.access(userId, ws, 'write');
    const r = await runRow(w.id, runId);
    if (!['running', 'waiting_approval'].includes(r.status)) throw conflict('This run has already finished.');
    await db.query("UPDATE workflow_runs SET status = 'canceled', finished_at = now(), updated_at = now() WHERE id = $1 AND status IN ('running', 'waiting_approval')", [r.id]);
    const { rows: [s] } = await db.query('SELECT job_id FROM workflow_run_steps WHERE run_id = $1 AND position = $2', [r.id, r.current_step]);
    // Only works while the provider has not started; otherwise the generation finishes and is kept.
    if (s?.job_id) await jobs.cancel(r.started_by, s.job_id).catch(() => {});
    await workspaces.log(db, w.id, userId, 'workflow.cancel', { runId });
    return getRun(userId, w.id, runId);
}

// ---- the engine ----------------------------------------------------------------------------

async function advanceTo(client, run, next) {
    const done = next >= run.definition.steps.length;
    await client.query(
        `UPDATE workflow_runs SET current_step = $2, status = $3, finished_at = CASE WHEN $3 = 'succeeded' THEN now() END,
            next_check_at = now(), locked_until = NULL, updated_at = now() WHERE id = $1`,
        [run.id, done ? run.definition.steps.length - 1 : next, done ? 'succeeded' : 'running'],
    );
    if (done) await notify(client, run, 'workflow.succeeded', `"${run.name}" finished`);
}

const notify = (c, run, kind, title) => c.query('INSERT INTO notifications (user_id, kind, title, body, link) VALUES ($1, $2, $3, NULL, $4)',
    [run.started_by, kind, title, `/dashboard/workflows/runs/${run.id}?ws=${run.organization_id}`]);

// What earlier steps and the inputs offer the current one.
async function contextFor(run) {
    const ctx = {};
    for (const i of run.definition.inputs) {
        ctx[`input.${i.key}`] = i.type === 'text' ? { text: run.inputs[i.key] } : { files: [{ type: 'upload', id: run.inputs[i.key] }] };
    }
    const { rows } = await db.query("SELECT step_key, output FROM workflow_run_steps WHERE run_id = $1 AND status = 'succeeded'", [run.id]);
    for (const s of rows) if (s.output) ctx[`steps.${s.step_key}`] = s.output;
    return ctx;
}

const fileRef = (ctx, ref) => {
    const found = ctx[ref]?.files?.[0];
    if (!found) throw new AppError('INPUT_MISSING', 'A file this step needs is no longer available.', 400);
    return { type: found.type, id: found.id };
};

// Posts hold library files, so a generation result is copied in first.
async function asUpload(run, w, ref) {
    if (ref.type === 'upload') return ref.id;
    return (await content.saveOutput(run.started_by, w.id, ref.id)).id;
}

// A generation started by a step: same pricing, limits and refunds as any other, never twice.
async function stepJob({ run, step, w, state }, request) {
    if (state.job_id) return null;
    let left = null;
    if (run.max_credits !== null) {
        left = run.max_credits - (await spent(run.id));
        if (left <= 0) throw new AppError('OVER_BUDGET', 'This run has reached its credit limit.', 400);
    }
    const { job } = await jobs.create({ userId: run.started_by, via: 'session' }, {
        // A run started with an API key spends within that key's limit.
        ...request, maxCredits: left, apiKeyId: run.api_key_id, workspaceId: w.kind === 'team' ? w.id : null,
        idempotencyKey: `wf:${run.id}:${step.position}:${state.attempt}`, source: 'workflow', workflowRunId: run.id,
    });
    return { wait: true, jobId: job.id };
}

// -> the finished job's outputs, or a "wait" while it is still working.
async function jobOutputs(jobId) {
    const { rows: [job] } = await db.query('SELECT id, status, error_code, error_message FROM generation_jobs WHERE id = $1', [jobId]);
    if (['queued', 'submitted', 'running'].includes(job.status)) return { waiting: { wait: true, jobId: job.id } };
    if (job.status !== 'succeeded') throw new AppError(job.error_code || 'GENERATION_FAILED', job.error_message || 'The generation did not finish.', 400);
    return { job, outputs: (await jobs.outputsFor([job.id], { signed: false })).get(job.id) || [] };
}

// A video job done by our own tools: queued once, then watched.
async function mediaStep({ run, step, w, state, ctx, config: c }, kind) {
    if (!state.task_id) {
        const source = await asUpload(run, w, fileRef(ctx, c.from));
        const task = await video.enqueue(db, w, run.started_by, source, kind, kind === 'clips' ? { count: c.count, seconds: c.seconds, aspect: c.aspect } : {});
        await db.query('UPDATE workflow_run_steps SET task_id = $3 WHERE run_id = $1 AND position = $2', [run.id, step.position, task.id]);
        return { wait: true };
    }
    const { rows: [task] } = await db.query('SELECT * FROM media_tasks WHERE id = $1', [state.task_id]);
    if (!task) throw new AppError('INPUT_MISSING', 'The video this step needs is no longer available.', 400);
    if (task.status === 'failed') throw new AppError('VIDEO_FAILED', task.error, 400);
    if (task.status !== 'succeeded') return { wait: true };
    return { output: { files: task.result.map((f) => ({ type: 'upload', id: f.id })) } };
}

// Each platform, with the chosen account where one was picked for it.
async function targetsFor(c, w) {
    const { rows } = await db.query('SELECT id, platform FROM social_profiles WHERE organization_id = $1 AND id = ANY($2::uuid[])', [w.id, c.accounts || []]);
    const platforms = new Set([...(c.platforms || []), ...rows.map((r) => r.platform)]);
    return [...platforms].map((platform) => ({ platform, profileId: rows.find((r) => r.platform === platform)?.id || null }));
}

const EXECUTE = {
    async generate(at) {
        const { config: c, ctx, state } = at;
        if (!state.job_id) {
            const media = Object.fromEntries(Object.entries(c.media || {}).map(([name, ref]) => [name, fileRef(ctx, ref)]));
            const params = { ...(c.params || {}), ...media, ...(c.prompt ? { prompt: render(c.prompt, ctx) } : {}) };
            return stepJob(at, { modelId: c.model, task: c.task, mode: c.mode, params });
        }
        const { waiting, job, outputs } = await jobOutputs(state.job_id);
        if (waiting) return waiting;
        const text = outputs.find((o) => o.kind === 'text')?.text;
        return { output: text !== undefined ? { text } : { files: outputs.map((o) => ({ type: 'output', id: o.id, jobId: job.id })) } };
    },
    async write(at) {
        const { run, config: c, ctx, w, state } = at;
        if (!state.job_id) {
            const source = render(c.input, ctx);
            const params = await copy.compose(run.started_by, w, { action: c.action, brief: source, text: source, language: c.language, platform: c.platform, tone: c.tone, brandId: c.brandId, count: 1 });
            return stepJob(at, { modelId: c.model || 'auto', task: 'text_generation', mode: c.mode, params });
        }
        const { waiting, outputs } = await jobOutputs(state.job_id);
        if (waiting) return waiting;
        const text = copy.parse(outputs.find((o) => o.kind === 'text')?.text).options[0]?.text;
        if (!text) throw new AppError('EMPTY_RESULT', 'The model wrote nothing usable.', 400);
        return { output: { text } };
    },
    video_clips: (at) => mediaStep(at, 'clips'),
    extract_audio: (at) => mediaStep(at, 'audio'),
    async publish_post({ run, config: c, ctx, w }) {
        const when = new Date(Date.now() + (c.delayMinutes ?? 60) * 60_000);
        await posts.schedule(run.started_by, w.id, ctx[c.post].postId, { at: when.toISOString() });
        return { output: { postId: ctx[c.post].postId, text: `Scheduled for ${when.toISOString()}` } };
    },
    async text({ config: c, ctx }) {
        return { output: { text: render(c.template, ctx) } };
    },
    async approval() {
        return { approval: true };
    },
    async save_to_library({ run, config: c, ctx, w }) {
        const id = await asUpload(run, w, fileRef(ctx, c.from));
        return { output: { files: [{ type: 'upload', id }] } };
    },
    async create_post({ run, config: c, ctx, w }) {
        const mediaIds = [];
        for (const ref of c.media || []) mediaIds.push(await asUpload(run, w, fileRef(ctx, ref)));
        const post = await posts.create(run.started_by, w.id, {
            title: render(c.title, ctx).slice(0, 200) || run.name, body: render(c.body, ctx), hashtags: c.hashtags || [],
            brandId: c.brandId || null, mediaIds, targets: await targetsFor(c, w),
        });
        return { output: { postId: post.id } };
    },
    async queue_post({ run, config: c, ctx, w }) {
        const postId = ctx[c.post]?.postId;
        const post = await posts.enqueue(run.started_by, w.id, postId, c.queueId);
        return { output: { postId, text: `Scheduled for ${new Date(post.scheduledAt).toISOString()}` } };
    },
};

// Skipped when its condition is false, or when a file or post it needs was never made because an
// earlier step was skipped. Missing text just renders as nothing.
function skipped(step, ctx, run) {
    if (step.when && !holds(step.when, ctx)) return true;
    const c = step.config;
    const needs = [...Object.values(c.media && !Array.isArray(c.media) ? c.media : {}), ...(Array.isArray(c.media) ? c.media : []), c.from, c.post].filter(Boolean);
    return needs.some((ref) => ref.startsWith('steps.') && !ctx[ref] && run.definition.steps.some((s) => `steps.${s.key}` === ref));
}

async function failRun(run, position, err) {
    const known = err instanceof AppError;
    if (!known) console.error(`[ai-worker] workflow run=${run.id}`, err);
    const message = known ? [err.message, ...Object.values(err.details || {}).flat()].filter((x) => typeof x === 'string').join(' ') : 'Something went wrong on our side.';
    await db.tx(async (c) => {
        const { rowCount } = await c.query("UPDATE workflow_runs SET status = 'failed', finished_at = now(), locked_until = NULL, updated_at = now() WHERE id = $1 AND status = 'running'", [run.id]);
        if (!rowCount) return;
        await c.query("UPDATE workflow_run_steps SET status = 'failed', error_code = $3, error = $4, finished_at = now() WHERE run_id = $1 AND position = $2",
            [run.id, position, known ? err.code : 'INTERNAL_ERROR', message.slice(0, 500)]);
        await notify(c, run, 'workflow.failed', `"${run.name}" stopped at a step`);
    });
}

async function advance(run) {
    const step = { ...run.definition.steps[run.current_step], position: run.current_step };
    try {
        // Membership and account status are checked again at every step.
        const { rows: [u] } = await db.query('SELECT status FROM users WHERE id = $1', [run.started_by]);
        if (u?.status !== 'ACTIVE') throw new AppError('ACCOUNT_INACTIVE', 'The account that started this run is not active.', 403);
        const w = await workspaces.access(run.started_by, run.organization_id, 'write');
        const { rows: [state] } = await db.query(
            "UPDATE workflow_run_steps SET status = 'running', started_at = COALESCE(started_at, now()) WHERE run_id = $1 AND position = $2 RETURNING *",
            [run.id, step.position],
        );
        const ctx = await contextFor(run);
        const result = skipped(step, ctx, run) ? { skip: true } : await EXECUTE[step.type]({ run, step, config: step.config, ctx, w, state });
        await db.tx(async (c) => {
            const { rows: [now] } = await c.query('SELECT status FROM workflow_runs WHERE id = $1 FOR UPDATE', [run.id]);
            if (now.status !== 'running') {
                // Cancelled while the step was working: remember the job so it can be seen.
                if (result.jobId) await c.query('UPDATE workflow_run_steps SET job_id = $3 WHERE run_id = $1 AND position = $2', [run.id, step.position, result.jobId]);
                return;
            }
            if (result.skip) {
                await c.query("UPDATE workflow_run_steps SET status = 'skipped', finished_at = now() WHERE run_id = $1 AND position = $2", [run.id, step.position]);
                await advanceTo(c, run, step.position + 1);
            } else if (result.wait) {
                await c.query('UPDATE workflow_run_steps SET job_id = COALESCE($3, job_id) WHERE run_id = $1 AND position = $2', [run.id, step.position, result.jobId || null]);
                await c.query('UPDATE workflow_runs SET next_check_at = now() + make_interval(secs => $2), locked_until = NULL, updated_at = now() WHERE id = $1', [run.id, POLL_MS / 1000]);
            } else if (result.approval) {
                await c.query("UPDATE workflow_run_steps SET status = 'waiting' WHERE run_id = $1 AND position = $2", [run.id, step.position]);
                await c.query("UPDATE workflow_runs SET status = 'waiting_approval', locked_until = NULL, updated_at = now() WHERE id = $1", [run.id]);
                await notify(c, run, 'workflow.approval', `"${run.name}" is waiting for your approval`);
            } else {
                await c.query("UPDATE workflow_run_steps SET status = 'succeeded', output = $3, finished_at = now() WHERE run_id = $1 AND position = $2", [run.id, step.position, JSON.stringify(result.output)]);
                await advanceTo(c, run, step.position + 1);
            }
        });
    } catch (err) {
        await failRun(run, step.position, err);
    }
}

async function runOnce(limit = config.worker.batchSize) {
    const { rows } = await db.query(
        `UPDATE workflow_runs SET locked_until = now() + make_interval(secs => $2)
         WHERE id IN (SELECT id FROM workflow_runs WHERE status = 'running' AND next_check_at <= now() AND (locked_until IS NULL OR locked_until < now())
                      ORDER BY next_check_at LIMIT $1 FOR UPDATE SKIP LOCKED)
         RETURNING *`,
        [limit, LEASE_SEC],
    );
    for (const r of rows) await advance(r);
    return rows.length;
}

const templates = () => TEMPLATES;

module.exports = { list, get, save, remove, estimate, start, runs, getRun, approve, retry, cancel, runOnce, templates, checkInputs, row };
