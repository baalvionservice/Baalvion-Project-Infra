'use strict';
// Background worker: drives generation jobs, delivers developer webhooks, expires credits.
// Safe to run several copies; work is claimed with FOR UPDATE SKIP LOCKED and leases.
const config = require('./config/appConfig');
const db = require('./db/pool');
const processor = require('./service/processor');
const wallet = require('./service/wallet');

let stopping = false;
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function jobsLoop() {
    while (!stopping) {
        let n = 0;
        try { n = await processor.runOnce(); } catch (err) { console.error('[ai-worker] job loop', err.message); }
        if (n === 0) await sleep(config.worker.pollIntervalMs);
    }
}

async function housekeepingLoop() {
    while (!stopping) {
        try {
            await processor.deliverWebhooks();
            const expired = await db.tx((c) => wallet.expireDue(c));
            if (expired) console.log(`[ai-worker] expired ${expired} credit buckets`);
        } catch (err) {
            console.error('[ai-worker] housekeeping', err.message);
        }
        await sleep(15_000);
    }
}

async function main() {
    console.log(`[ai-worker] started, polling every ${config.worker.pollIntervalMs}ms`);
    const loops = [jobsLoop(), housekeepingLoop()];
    const stop = async () => {
        if (stopping) return;
        stopping = true;
        console.log('[ai-worker] stopping');
        await Promise.allSettled(loops);
        await db.pool.end();
        process.exit(0);
    };
    process.on('SIGTERM', stop);
    process.on('SIGINT', stop);
}

main();
