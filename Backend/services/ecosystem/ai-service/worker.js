'use strict';
// Background worker: drives generation jobs, delivers developer webhooks, expires credits.
// Safe to run several copies; work is claimed with FOR UPDATE SKIP LOCKED and leases.
const config = require('./config/appConfig');
const db = require('./db/pool');
const processor = require('./service/processor');
const wallet = require('./service/wallet');
const paymentSpine = require('./service/paymentSpine');
const privacy = require('./service/privacy');
const providerBilling = require('./service/providerBilling');
const files = require('./service/files');
const posts = require('./service/posts');
const publisher = require('./service/publisher');
const analytics = require('./service/analytics');
const video = require('./service/video');
const schedules = require('./service/schedules');
const workflows = require('./service/workflows');
const retention = require('./service/retention');
const billing = require('./billing/service');
const international = require('./billing/international');

let stopping = false;
let lastBillingRun = 0;
let lastPurge = 0;
let lastAnalytics = 0;
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function jobsLoop() {
    while (!stopping) {
        let n = 0;
        try { n = await processor.runOnce(); n += await workflows.runOnce(); } catch (err) { console.error('[ai-worker] job loop', err.code || '', err.message); }
        if (n === 0) await sleep(config.worker.pollIntervalMs);
    }
}

// Its own loop: sending a video can take minutes and must not hold up payments or expiry.
async function publishingLoop() {
    while (!stopping) {
        let n = 0;
        try {
            n = await publisher.runOnce();
            if (Date.now() - lastAnalytics > 10 * 60_000) {
                lastAnalytics = Date.now();
                const a = await analytics.collect();
                if (a.posts || a.accounts || a.errors) console.log('[ai-worker] social figures', JSON.stringify(a));
            }
        } catch (err) {
            console.error('[ai-worker] publishing', err.code || '', err.message);
        }
        if (n === 0) await sleep(10_000);
    }
}

// Video work is heavy; one at a time per worker.
async function videoLoop() {
    while (!stopping) {
        let n = 0;
        try { n = await video.runOnce(); } catch (err) { console.error('[ai-worker] video', err.code || '', err.message); }
        if (n === 0) await sleep(config.worker.pollIntervalMs);
    }
}

const heartbeat = () => db.query("INSERT INTO worker_heartbeats (name) VALUES ('worker') ON CONFLICT (name) DO UPDATE SET seen_at = now()");

async function housekeepingLoop() {
    while (!stopping) {
        try {
            await heartbeat();
            await processor.deliverWebhooks();
            await privacy.drainDeletions();
            await privacy.purgeExpiredMarkers();
            if (Date.now() - lastPurge > 6 * 3600_000) {
                lastPurge = Date.now();
                const removed = await retention.purge();
                if (removed) console.log(`[ai-worker] retention removed ${removed} old records`);
            }
            const started = await schedules.runDue();
            if (started) console.log(`[ai-worker] started ${started} scheduled workflows`);
            const due = await posts.releaseDue();
            if (due) console.log(`[ai-worker] ${due} posts are due`);
            const gone = await files.expireDue();
            if (gone) console.log(`[ai-worker] expired ${gone} files`);
            // fal's billing data lags; once every ten minutes is plenty.
            if (Date.now() - lastBillingRun > 10 * 60_000) {
                lastBillingRun = Date.now();
                const b = await providerBilling.reconcile().catch((err) => ({ error: err.message }));
                if (b.reconciled || b.error) console.log('[ai-worker] provider billing', JSON.stringify(b));
            }
            const paid = await billing.reconcile();
            if (paid.fulfilled || paid.renewed || paid.errors) console.log('[ai-worker] payment catch-up', JSON.stringify(paid));
            const abroad = await international.reconcile();
            if (abroad.fulfilled || abroad.errors) console.log('[ai-worker] paypal catch-up', JSON.stringify(abroad));
            const spine = await paymentSpine.reportPending();
            if (spine.reported || spine.failed) console.log(`[ai-worker] payment spine: ${spine.reported} reported, ${spine.failed} failed`);
            const expired = await db.tx((c) => wallet.expireDue(c));
            if (expired) console.log(`[ai-worker] expired ${expired} credit buckets`);
        } catch (err) {
            console.error('[ai-worker] housekeeping', err.code || '', err.message);
        }
        await sleep(15_000);
    }
}

async function main() {
    console.log(`[ai-worker] started, polling every ${config.worker.pollIntervalMs}ms`);
    paymentSpine.startRelay();
    const loops = [jobsLoop(), housekeepingLoop(), publishingLoop(), videoLoop()];
    const stop = async () => {
        if (stopping) return;
        stopping = true;
        console.log('[ai-worker] stopping');
        await Promise.allSettled(loops);
        // Replies still being waited for. If we are killed first, those jobs are refunded later.
        await processor.idle();
        await paymentSpine.stopRelay();
        await db.pool.end();
        process.exit(0);
    };
    process.on('SIGTERM', stop);
    process.on('SIGINT', stop);
}

main();
