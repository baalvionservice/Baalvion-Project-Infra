'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const db = require('../db/pool');
const config = require('../config/appConfig');
const catalog = require('../registry/catalog');
const store = require('../registry/store');
const engine = require('../registry/engine');
const adapters = require('../providers');
const providerStore = require('./providers');
const settings = require('./settings');
const wallet = require('./wallet');
const storage = require('./storage');
const classifier = require('./classifier');
const { sniff, imageSize } = require('../utils/media');

// Longer than the largest provider timeout an admin can set (180s). A shorter lease would let a
// second worker send the same job while the first is still waiting for the provider.
const LEASE_SEC = 210;
// Failures that say "this provider cannot take the work now", where another one might.
const FAILOVER_CODES = new Set(['PROVIDER_ACCOUNT_BLOCKED', 'PROVIDER_BUSY', 'PROVIDER_UNREACHABLE', 'PROVIDER_NOT_CONFIGURED', 'PROVIDER_ERROR']);
// Failures caused by the request itself; they say nothing about the provider's health.
const REQUEST_FAULTS = new Set(['PROVIDER_REJECTED_INPUT', 'CONTENT_BLOCKED']);

const USER_MESSAGE = {
    PROVIDER_REJECTED_INPUT: 'The model rejected these settings.',
    CONTENT_BLOCKED: 'The safety filter blocked this request. Try a different prompt or image.',
    PROVIDER_ACCOUNT_BLOCKED: 'Generation is temporarily unavailable. We have been alerted.',
};

const backoffMs = (attempt) => Math.min(30_000, 2000 * 2 ** Math.max(0, attempt - 1));
const pollDelayMs = (job) => {
    const age = Date.now() - new Date(job.submitted_at || job.created_at).getTime();
    if (age < 30_000) return 2000;
    if (age < 180_000) return 5000;
    return 15_000;
};

async function claim(limit) {
    const { rows } = await db.query(
        `UPDATE generation_jobs SET locked_until = now() + make_interval(secs => $2)
         WHERE id IN (
            SELECT id FROM generation_jobs
            WHERE status IN ('queued', 'submitted', 'running') AND next_poll_at <= now()
              AND (locked_until IS NULL OR locked_until < now())
            ORDER BY next_poll_at LIMIT $1 FOR UPDATE SKIP LOCKED)
         RETURNING *`,
        [limit, LEASE_SEC],
    );
    return rows;
}

async function reschedule(jobId, delayMs, patch = {}) {
    const sets = ['next_poll_at = now() + make_interval(secs => $2)', 'locked_until = NULL', 'updated_at = now()'];
    const args = [jobId, delayMs / 1000];
    for (const [col, val] of Object.entries(patch)) {
        args.push(val);
        sets.push(`${col} = $${args.length}`);
    }
    // Never write over a job that has finished: that would revive a cancelled, refunded one.
    const { rowCount } = await db.query(`UPDATE generation_jobs SET ${sets.join(', ')} WHERE id = $1 AND status IN ('queued', 'submitted', 'running')`, args);
    return rowCount > 0;
}

async function notify(c, userId, { kind, title, body, link }) {
    await c.query('INSERT INTO notifications (user_id, kind, title, body, link) VALUES ($1, $2, $3, $4, $5)', [userId, kind, title, body, link]);
}

async function enqueueDeveloperWebhooks(c, job, event) {
    if (!job.api_key_id) return;
    await c.query(
        `INSERT INTO webhook_deliveries (webhook_id, job_id, event, status)
         SELECT id, $2, $3, 'pending' FROM developer_webhooks WHERE user_id = $1 AND active
         ON CONFLICT DO NOTHING`,
        [job.user_id, job.id, event],
    );
}

async function fail(job, code, message, { providerError = false } = {}) {
    await db.tx(async (c) => {
        const { rows: [locked] } = await c.query('SELECT status, reservation_id FROM generation_jobs WHERE id = $1 FOR UPDATE', [job.id]);
        if (!['queued', 'submitted', 'running'].includes(locked.status)) return;
        await c.query(
            `UPDATE generation_jobs SET status = 'failed', error_code = $2, error_message = $3, charged_credits = 0, provider_error = $4,
                completed_at = now(), locked_until = NULL, updated_at = now() WHERE id = $1`,
            [job.id, code, String(message).slice(0, 500), providerError],
        );
        if (locked.reservation_id) await wallet.release(c, locked.reservation_id, 'Generation failed, credits returned');
        await notify(c, job.user_id, {
            kind: 'generation.failed', title: 'A generation failed', body: locked.reservation_id ? 'Your credits have been returned.' : null, link: `/dashboard/history?job=${job.id}`,
        });
        await enqueueDeveloperWebhooks(c, job, 'generation.failed');
    });
}

// Moves a job the first provider never accepted to the next candidate. The credits already
// reserved cover it: fallbacks were only kept if they cost no more.
async function failover(job, why) {
    const queue = [...(job.input.fallbacks || [])];
    while (queue.length) {
        const next = queue.shift();
        const model = await store.get(next.modelId);
        if (!model || (await catalog.unavailableReason(model, job.channel))) continue;
        if (providerStore.circuitOpen(await providerStore.get(model.providerId))) continue;
        const route = { ...job.routing, failedOver: [...(job.routing.failedOver || []), { from: job.model_id, why }] };
        await reschedule(job.id, 0, {
            status: 'queued', model_id: model.id, provider: model.providerId, provider_model_id: model.providerModelId,
            input: JSON.stringify({ params: next.params, media: next.media, fallbacks: queue }), routing: JSON.stringify(route),
            estimated_cost_usd_micros: next.usdMicros, attempts: 0,
        });
        console.warn(JSON.stringify({ evt: 'generation.failover', jobId: job.id, from: job.model_id, to: model.id, why }));
        return true;
    }
    return false;
}

async function inflight(provider) {
    const { rows: [{ n }] } = await db.query("SELECT COUNT(*)::int AS n FROM generation_jobs WHERE provider = $1 AND status IN ('submitted', 'running')", [provider.id]);
    return n < provider.max_inflight;
}

async function mediaRows(job, columns) {
    const out = {};
    for (const [name, ref] of Object.entries(job.input.media || {})) {
        const table = ref.type === 'upload' ? 'uploads' : 'generation_outputs';
        // Still theirs, or still a file of a team they belong to.
        const owner = ref.type === 'upload'
            ? '((user_id = $2 AND workspace_id IS NULL) OR workspace_id IN (SELECT organization_id FROM organization_members WHERE user_id = $2))'
            : 'user_id = $2';
        const { rows: [row] } = await db.query(`SELECT ${columns} FROM ${table} WHERE id = $1 AND ${owner} AND deleted_at IS NULL`, [ref.id, job.user_id]);
        out[name] = row || null;
    }
    return out;
}

const context = async (job) => {
    const model = await store.get(job.model_id);
    const provider = await providerStore.get(job.provider);
    const adapter = adapters.get(provider?.adapter);
    const { values: creds } = await providerStore.credentials(job.provider);
    return { model, provider, adapter, creds };
};

const timedOut = (job) => Date.now() - new Date(job.created_at).getTime() > config.worker.jobTimeoutMin * 60_000;

// A provider that answers with the result itself gives us no id to ask about later. The job is
// marked as sent before the call, so a worker that dies midway refunds it instead of sending it
// again, and the call runs beside the loop so a long one holds nothing else up.
const direct = new Set();
const idle = () => Promise.all([...direct]);

function runDirect(job, adapter, request) {
    const task = (async () => {
        try {
            const result = await adapter.submit(request);
            try {
                await complete(job, result);
            } catch (err) {
                // The reply cannot be asked for again.
                console.error(`[ai-worker] finalise failed job=${job.id}`, err.message);
                await fail(job, 'FINALISE_FAILED', 'The result could not be saved. Your credits have been returned.');
            }
        } catch (err) {
            await submitFailed(job, err);
        }
    })().catch((err) => console.error(`[ai-worker] job=${job.id} unexpected`, err)).finally(() => direct.delete(task));
    direct.add(task);
}

async function submitFailed(job, err) {
    // Our own failure (database, bug), not the provider's: never report it as a provider error.
    if (!(err instanceof adapters.ProviderError)) {
        console.error(JSON.stringify({ evt: 'generation.internal_error', jobId: job.id, msg: err.message }));
        return fail(job, 'INTERNAL_ERROR', 'Something went wrong on our side. Your credits have been returned.');
    }
    const providerFault = !REQUEST_FAULTS.has(err.code);
    if (providerFault) await providerStore.recordFailure(job.provider, err.message);
    console.error(JSON.stringify({ evt: err.code === 'PROVIDER_ACCOUNT_BLOCKED' ? 'provider.account_blocked' : 'provider.submit_failed', provider: job.provider, jobId: job.id, msg: err.message }));

    // Only work the provider certainly did not take may be resent or moved elsewhere.
    if (err.accepted === false) {
        if (FAILOVER_CODES.has(err.code) && (await failover(job, err.code))) return;
        const attempts = job.attempts + 1;
        if (err.retryable && attempts < config.worker.maxSubmitAttempts) {
            return reschedule(job.id, backoffMs(attempts), { status: 'queued', attempts, error_message: String(err.message).slice(0, 500) });
        }
    }
    return fail(job, err.code, USER_MESSAGE[err.code] || 'The provider could not start this generation.', { providerError: providerFault });
}

async function submit(job) {
    const { model, provider, adapter, creds } = await context(job);
    if (!model) return fail(job, 'MODEL_REMOVED', 'This model is no longer offered.');
    // Permission, credentials or the model switch may have changed since the job was queued.
    const reason = await catalog.unavailableReason(model, job.channel);
    if (reason) {
        if (await failover(job, reason)) return;
        return fail(job, reason === 'provider_not_configured' ? 'PROVIDER_NOT_CONFIGURED' : 'MODEL_UNAVAILABLE', 'This model is not available right now.');
    }
    if (providerStore.circuitOpen(provider)) {
        if (await failover(job, 'circuit_open')) return;
        if (timedOut(job)) return fail(job, 'PROVIDER_UNAVAILABLE', 'The provider is unavailable. Please try again later.', { providerError: true });
        return reschedule(job.id, 15_000);
    }
    if (!(await inflight(provider))) return reschedule(job.id, 3000);

    const rows = await mediaRows(job, 'storage_key, content_type, width, height');
    const media = {};
    for (const [name, row] of Object.entries(rows)) {
        if (!row?.storage_key) return fail(job, 'INPUT_MISSING', 'An input file is no longer available.');
        media[name] = { url: await storage.providerUrl(row.storage_key, row.content_type), width: row.width, height: row.height };
    }

    const request = {
        model,
        input: engine.buildInput(model, job.input.params, media),
        webhookUrl: config.webhookBase ? adapter.webhookUrl(config.webhookBase, job) : undefined,
        creds,
        timeoutMs: provider.timeout_ms,
        jobTimeoutSec: config.worker.jobTimeoutMin * 60,
    };
    if (adapter.direct) {
        // "running", so it cannot be cancelled: the provider is already working on it.
        const { rowCount } = await db.query(
            `UPDATE generation_jobs SET status = 'running', provider_request_id = $2, submitted_at = now(), attempts = attempts + 1,
                locked_until = now() + make_interval(secs => $3), updated_at = now() WHERE id = $1 AND status = 'queued'`,
            [job.id, `direct:${job.id}:${job.attempts + 1}`, LEASE_SEC],
        );
        if (rowCount) runDirect({ ...job, status: 'running' }, adapter, request);
        return;
    }
    try {
        const r = await adapter.submit(request);
        const sent = {
            provider_request_id: r.requestId, provider_status_url: r.statusUrl,
            provider_response_url: r.responseUrl, provider_cancel_url: r.cancelUrl,
        };
        if (!(await reschedule(job.id, 2000, { status: 'submitted', ...sent, submitted_at: new Date(), attempts: job.attempts + 1 }))) {
            console.warn(JSON.stringify({ evt: 'generation.finished_during_submit', provider: job.provider, jobId: job.id, requestId: r.requestId }));
            await adapter.cancel({ ...job, ...sent }, creds).catch((err) => console.warn(`[ai-worker] could not cancel at provider job=${job.id}: ${err.message}`));
        }
    } catch (err) {
        await submitFailed(job, err);
    }
}

// Enough of a file to identify it and read an image's dimensions.
const HEAD_BYTES = 256 * 1024;
async function headOf(file) {
    const handle = await fs.open(file, 'r');
    try {
        const buf = Buffer.alloc(HEAD_BYTES);
        const { bytesRead } = await handle.read(buf, 0, HEAD_BYTES, 0);
        return buf.subarray(0, bytesRead);
    } finally {
        await handle.close();
    }
}

async function storeOutputs(job, parsed, adapter, creds) {
    const stored = [];
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-output-'));
    try {
        for (const [i, out] of parsed.entries()) {
            if (out.kind === 'text') {
                await classifier.text(String(out.text || ''));
                stored.push({ ...out, position: i });
                continue;
            }
            const file = path.join(dir, String(i));
            let size;
            if (out.data) {
                if (out.data.length > config.storage.maxOutputBytes) throw new Error('output too large');
                await fs.writeFile(file, out.data);
                size = out.data.length;
            } else {
                size = await storage.fetchToFile(out.url, file, { allowHost: adapter.outputHost, headers: adapter.outputHeaders(creds) });
            }
            const head = await headOf(file);
            const detected = sniff(head);
            const contentType = detected?.type || out.contentType || 'application/octet-stream';
            if (out.kind === 'image' && (await classifier.enabled())) await classifier.image(await fs.readFile(file), contentType);
            const key = `outputs/${job.user_id}/${job.id}/${i}.${detected?.ext || 'bin'}`;
            await storage.putFile(key, file, contentType, size);
            const dims = out.kind === 'image' ? (imageSize(head, contentType) || {}) : {};
            stored.push({ kind: out.kind, position: i, key, contentType, bytes: size, width: dims.width || out.width || null, height: dims.height || out.height || null });
        }
    } finally {
        await fs.rm(dir, { recursive: true, force: true });
    }
    return stored;
}

async function complete(job, inline = null) {
    const { model, adapter, creds } = await context(job);
    if (!model) return fail(job, 'MODEL_REMOVED', 'This model is no longer offered.');
    const result = inline ?? (await adapter.result(job, creds));
    // A direct provider hands over the files; the others are described by the model's output map.
    const parsed = result?.files || engine.parseOutput(model, result || {});
    if (engine.allBlocked(model, result || {}, parsed)) return fail(job, 'CONTENT_BLOCKED', 'The result was blocked by the safety filter.');
    if (!parsed.length) return fail(job, 'EMPTY_RESULT', 'The model returned no output. This can happen when a safety filter blocks the result.', { providerError: true });

    let stored;
    try {
        stored = await storeOutputs(job, parsed.filter((o) => !o.flagged), adapter, creds);
    } catch (err) {
        if (err.code === 'CONTENT_NOT_ALLOWED') return fail(job, 'CONTENT_BLOCKED', USER_MESSAGE.CONTENT_BLOCKED);
        throw err;
    }
    const rows = await mediaRows(job, 'width, height');
    const media = Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, v || {}]));
    const computedUsd = engine.cost(model, job.input.params, media, stored, result?.tokens);
    const billedUsd = adapter.billedUsdMicros(result);
    const basis = await settings.get('credit_cost_basis_usd_micros');
    let actualCredits = job.estimated_credits;
    if (model.creditsOverride) actualCredits = model.creditsOverride * (job.input.params.num_images ? stored.length : 1);
    else if (computedUsd !== null) actualCredits = catalog.creditsFor(computedUsd, basis);
    // Never charge more than the quote the user accepted.
    const charge = job.channel === 'staff_test' ? 0 : Math.min(job.estimated_credits, actualCredits);

    await db.tx(async (c) => {
        const { rows: [locked] } = await c.query('SELECT status, reservation_id FROM generation_jobs WHERE id = $1 FOR UPDATE', [job.id]);
        if (!['submitted', 'running'].includes(locked.status)) {
            // Cancelled while we were fetching: the files belong to nobody. A job already
            // finished by another worker keeps them, as they are the same files.
            if (locked.status === 'canceled') {
                for (const o of stored) if (o.key) await c.query('INSERT INTO storage_deletions (storage_key) VALUES ($1) ON CONFLICT DO NOTHING', [o.key]);
            }
            return;
        }
        for (const o of stored) {
            await c.query(
                `INSERT INTO generation_outputs (job_id, user_id, position, kind, storage_key, content_type, bytes, width, height, text_content)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (job_id, position) DO NOTHING`,
                [job.id, job.user_id, o.position, o.kind, o.key || null, o.contentType, o.bytes || null, o.width || null, o.height || null, o.text || null],
            );
        }
        if (locked.reservation_id) await wallet.settle(c, locked.reservation_id, charge, `${model.name} generation`);
        await c.query(
            `UPDATE generation_jobs SET status = 'succeeded', charged_credits = $2, actual_cost_usd_micros = $3,
                provider_billed_usd_micros = $4::bigint, provider_billed_at = CASE WHEN $4::bigint IS NULL THEN NULL ELSE now() END,
                completed_at = now(), locked_until = NULL, updated_at = now(), error_message = NULL WHERE id = $1`,
            [job.id, charge, computedUsd, billedUsd],
        );
        if (job.project_id) {
            await c.query('INSERT INTO project_items (project_id, output_id) SELECT $1, id FROM generation_outputs WHERE job_id = $2 ON CONFLICT DO NOTHING', [job.project_id, job.id]);
        }
        // A real result from the real provider is what proves a model works.
        await c.query('UPDATE models SET verified_at = now(), verified_job_id = $2 WHERE id = $1 AND verified_at IS NULL', [model.id, job.id]);
        await notify(c, job.user_id, { kind: 'generation.succeeded', title: `${model.name} finished`, body: null, link: `/dashboard/history?job=${job.id}` });
        await enqueueDeveloperWebhooks(c, job, 'generation.succeeded');
    });
    store.invalidate();
    await providerStore.recordSuccess(job.provider);
}

async function poll(job) {
    const { provider, adapter, creds } = await context(job);
    if (!adapter) return fail(job, 'PROVIDER_NOT_CONFIGURED', 'The generation provider is not available.');
    // Only reached once the lease has run out: the worker that was waiting for the reply is gone.
    if (adapter.direct) return fail(job, 'RESULT_LOST', 'We lost the connection while the model was working. Your credits have been returned.', { providerError: true });
    if (timedOut(job)) {
        await adapter.cancel(job, creds).catch(() => {});
        await providerStore.recordFailure(job.provider, 'generation timed out');
        return fail(job, 'TIMEOUT', 'The generation took too long and was stopped.', { providerError: true });
    }
    let s;
    try {
        s = await adapter.status(job, creds, provider.timeout_ms);
    } catch (err) {
        // Asking again is free and safe, so keep polling until the job timeout.
        if (err.retryable) return reschedule(job.id, backoffMs(2));
        await providerStore.recordFailure(job.provider, err.message);
        return fail(job, err.code || 'PROVIDER_ERROR', 'Lost track of this generation at the provider.', { providerError: true });
    }
    if (s.state === 'queued' || s.state === 'running') {
        return reschedule(job.id, pollDelayMs(job), s.state === 'running' && job.status !== 'running' ? { status: 'running' } : {});
    }
    if (s.state === 'failed') {
        console.warn(JSON.stringify({ evt: 'provider.generation_failed', provider: job.provider, jobId: job.id, type: s.errorType, msg: s.error }));
        if (/content_policy_violation/.test(`${s.errorType} ${s.error}`)) return fail(job, 'CONTENT_BLOCKED', USER_MESSAGE.CONTENT_BLOCKED);
        await providerStore.recordFailure(job.provider, s.error);
        return fail(job, 'PROVIDER_FAILED', 'The model could not complete this generation.', { providerError: true });
    }
    try {
        await complete(job, s.result);
    } catch (err) {
        console.error(`[ai-worker] finalise failed job=${job.id}`, err.message);
        if (err.retryable !== false && job.attempts < 8) return reschedule(job.id, backoffMs(job.attempts + 1), { attempts: job.attempts + 1 });
        return fail(job, 'FINALISE_FAILED', 'The result could not be saved.');
    }
}

async function process(job) {
    try {
        if (job.status === 'queued') return await submit(job);
        return await poll(job);
    } catch (err) {
        console.error(`[ai-worker] job=${job.id} unexpected`, err);
        return reschedule(job.id, 10_000).catch(() => {});
    }
}

async function runOnce() {
    const jobs = await claim(config.worker.batchSize);
    await Promise.all(jobs.map(process));
    return jobs.length;
}

// ---- developer webhooks ---------------------------------------------------------------

const secrets = require('../utils/secrets');

async function deliverWebhooks(limit = 20) {
    const { rows } = await db.query(
        `UPDATE webhook_deliveries SET next_attempt_at = now() + interval '60 seconds'
         WHERE id IN (SELECT id FROM webhook_deliveries WHERE status = 'pending' AND next_attempt_at <= now()
                      ORDER BY next_attempt_at LIMIT $1 FOR UPDATE SKIP LOCKED)
         RETURNING *`,
        [limit],
    );
    for (const d of rows) {
        const { rows: [hook] } = await db.query('SELECT url, secret_ciphertext, active FROM developer_webhooks WHERE id = $1', [d.webhook_id]);
        if (!hook?.active) {
            await db.query("UPDATE webhook_deliveries SET status = 'failed', last_error = 'webhook disabled' WHERE id = $1", [d.id]);
            continue;
        }
        const { rows: [job] } = await db.query('SELECT * FROM generation_jobs WHERE id = $1', [d.job_id]);
        const jobsSvc = require('./jobs');
        const outs = await jobsSvc.outputsFor([job.id]);
        const body = JSON.stringify({ event: d.event, data: await jobsSvc.view(job, outs.get(job.id) || []) });
        const ts = Math.floor(Date.now() / 1000);
        const sig = crypto.createHmac('sha256', secrets.decrypt(hook.secret_ciphertext)).update(`${ts}.${body}`).digest('hex');
        let status = 0;
        let error = null;
        try {
            const res = await require('../utils/safeUrl').postPublic(hook.url, {
                headers: { 'Content-Type': 'application/json', 'Baalvion-Signature': `t=${ts},v1=${sig}`, 'Baalvion-Event': d.event, 'Baalvion-Delivery': d.id },
                body,
                timeoutMs: 10_000,
            });
            status = res.status;
        } catch (err) {
            error = err.message;
        }
        const attempts = d.attempts + 1;
        if (status >= 200 && status < 300) {
            await db.query("UPDATE webhook_deliveries SET status = 'delivered', attempts = $2, last_status = $3 WHERE id = $1", [d.id, attempts, status]);
        } else if (attempts >= 8) {
            await db.query("UPDATE webhook_deliveries SET status = 'failed', attempts = $2, last_status = $3, last_error = $4 WHERE id = $1", [d.id, attempts, status || null, error]);
        } else {
            await db.query(
                'UPDATE webhook_deliveries SET attempts = $2, last_status = $3, last_error = $4, next_attempt_at = now() + make_interval(secs => $5) WHERE id = $1',
                [d.id, attempts, status || null, error, 30 * 2 ** attempts],
            );
        }
    }
    return rows.length;
}

module.exports = { runOnce, process, claim, complete, fail, deliverWebhooks, idle };
