'use strict';
process.env.FAL_KEY = 'test-fal-key';
process.env.FAL_BILLING_KEY = 'test-billing-key';

const { db, resetSchema, openForCustomers, makeUser } = require('./helpers');
const processor = require('../service/processor');
const providerBilling = require('../service/providerBilling');
const wallet = require('../service/wallet');

const realFetch = global.fetch;
let falMode = 'ok';
let lastSubmit = null;
const billingPages = [];

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

beforeAll(async () => {
    await resetSchema();
    await openForCustomers();
    global.fetch = async (input, init = {}) => {
        const url = new URL(typeof input === 'string' ? input : input.toString());
        if (url.hostname === 'queue.fal.run' && init.method === 'POST') {
            lastSubmit = { headers: init.headers, url };
            if (falMode === 'locked') return json(403, { detail: 'Account locked: insufficient balance' });
            if (falMode === 'unsafe-input') return json(422, { detail: 'flagged', type: 'content_policy_violation' });
            const id = `req_${Math.random().toString(36).slice(2)}`;
            return json(200, { request_id: id, status_url: `https://queue.fal.run/fal-ai/flux/requests/${id}/status`, response_url: `https://queue.fal.run/fal-ai/flux/requests/${id}`, cancel_url: `https://queue.fal.run/fal-ai/flux/requests/${id}/cancel` });
        }
        if (url.hostname === 'queue.fal.run' && url.pathname.endsWith('/status')) {
            return json(200, falMode === 'unsafe-output' ? { status: 'COMPLETED', error: 'blocked', error_type: 'content_policy_violation' } : { status: 'IN_PROGRESS' });
        }
        if (url.hostname === 'api.fal.ai' && url.pathname === '/v1/models/billing-events') {
            expect(init.headers.Authorization).toBe('Key test-billing-key');
            expect(url.searchParams.get('start')).toBeTruthy();
            return json(200, billingPages.shift() ?? { billing_events: [], has_more: false, next_cursor: null });
        }
        if (url.hostname === 'api.fal.ai' && url.pathname === '/v1/account/billing') {
            return json(200, { username: 'baalvion', credits: { current_balance: 12.5, currency: 'USD' } });
        }
        return realFetch(input, init);
    };
});
afterAll(async () => { global.fetch = realFetch; await db.pool.end(); });

async function queuedJob(sub) {
    const userId = await makeUser(sub);
    await db.tx((c) => wallet.grant(c, { userId, credits: 50, source: 'purchase', originRef: `p-${sub}`, reason: 'test' }));
    const { reservationId } = await db.tx((c) => wallet.reserve(c, { userId, amount: 5, reason: 'job' }));
    const { rows: [j] } = await db.query(
        `INSERT INTO generation_jobs (user_id, model_id, category, task, status, input, provider, provider_model_id, reservation_id, estimated_credits)
         VALUES ($1, 'flux-dev', 'image', 'text_to_image', 'queued', '{"params":{"prompt":"a lighthouse","aspect_ratio":"1:1","quality":"standard","num_images":1},"media":{}}', 'fal', 'fal-ai/flux/dev', $2, 5) RETURNING *`,
        [userId, reservationId],
    );
    return { userId, job: j };
}

const reload = async (id) => (await db.query('SELECT * FROM generation_jobs WHERE id = $1', [id])).rows[0];

test('every submit asks fal to expire its public copy after six hours', async () => {
    falMode = 'ok';
    const { job } = await queuedJob('lifecycle');
    await processor.process(job);
    expect(JSON.parse(lastSubmit.headers['X-Fal-Object-Lifecycle-Preference'])).toEqual({ expiration_duration_seconds: 21600 });
    expect((await reload(job.id)).status).toBe('submitted');
});

test('a locked fal account fails the job with its own code, refunds, and shows in health', async () => {
    falMode = 'locked';
    const { userId, job } = await queuedJob('locked');
    await processor.process(job);
    const j = await reload(job.id);
    expect(j).toMatchObject({ status: 'failed', error_code: 'PROVIDER_ACCOUNT_BLOCKED', charged_credits: 0 });
    expect(j.error_message).toMatch(/temporarily unavailable/);
    expect(await db.tx((c) => wallet.available(c, userId))).toBe(50);
    expect(await providerBilling.blockedRecently()).toEqual([expect.objectContaining({ provider: 'fal', count: 1 })]);
});

test('a safety block at submit or during processing tells the user plainly', async () => {
    falMode = 'unsafe-input';
    const a = await queuedJob('unsafe-in');
    await processor.process(a.job);
    expect(await reload(a.job.id)).toMatchObject({ status: 'failed', error_code: 'CONTENT_BLOCKED' });

    falMode = 'ok';
    const b = await queuedJob('unsafe-out');
    await processor.process(b.job);
    falMode = 'unsafe-output';
    await processor.process(await reload(b.job.id));
    const j = await reload(b.job.id);
    expect(j).toMatchObject({ status: 'failed', error_code: 'CONTENT_BLOCKED' });
    expect(j.error_message).toMatch(/safety filter/);
});

test('real fal charges are summed per request across pages, in exact micro-USD', async () => {
    const { job } = await queuedJob('billed');
    await db.query("UPDATE generation_jobs SET status = 'succeeded', provider_request_id = 'req_billed', completed_at = now() - interval '20 minutes' WHERE id = $1", [job.id]);
    billingPages.push(
        { billing_events: [{ request_id: 'req_billed', endpoint_id: 'fal-ai/flux/dev', unit: 'megapixel', quantity: 1, cost_total: 0.025, cost_estimate_nano_usd: 25000000, timestamp: new Date().toISOString() }], has_more: true, next_cursor: 'Mg==' },
        { billing_events: [{ request_id: 'req_billed', endpoint_id: 'fal-ai/flux/dev', unit: 'megapixel', quantity: 0.5, cost_total: 0.0125, cost_estimate_nano_usd: 12500000, timestamp: new Date().toISOString() }], has_more: false, next_cursor: null },
    );
    expect(await providerBilling.reconcile()).toEqual({ reconciled: 1 });
    expect(Number((await reload(job.id)).provider_billed_usd_micros)).toBe(37500);
    expect(await providerBilling.reconcile()).toEqual({ reconciled: 0 });
});

test('the fal balance is read with the billing key and flagged when low', async () => {
    const b = await providerBilling.balanceFor('fal');
    expect(b).toMatchObject({ provider: 'fal', amount: 12.5, currency: 'USD', low: true, threshold: 20 });
});

test('an internal failure is never reported as the provider\'s', async () => {
    falMode = 'ok';
    const a = await queuedJob('dup-a');
    await processor.process(a.job);
    const { provider_request_id: taken } = await reload(a.job.id);
    const b = await queuedJob('dup-b');
    // Force a database conflict on save: fal "returns" an id another job already holds.
    const prev = global.fetch;
    global.fetch = async (input, init) => (new URL(String(input)).hostname === 'queue.fal.run' && init.method === 'POST'
        ? json(200, { request_id: taken, status_url: 'https://queue.fal.run/fal-ai/flux/requests/x/status', response_url: 'https://queue.fal.run/fal-ai/flux/requests/x', cancel_url: 'https://queue.fal.run/fal-ai/flux/requests/x/cancel' })
        : prev(input, init));
    await processor.process(b.job);
    global.fetch = prev;
    const j = await reload(b.job.id);
    expect(j).toMatchObject({ status: 'failed', error_code: 'INTERNAL_ERROR', charged_credits: 0 });
});
