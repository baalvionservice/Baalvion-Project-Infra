'use strict';

const { Worker } = require('bullmq');
const config = require('../config/appConfig');
const { newQueueConnection } = require('../config/redisClient');
const db = require('../models');
const importService = require('../service/directory/importService');
const { QUEUE_NAME } = require('../queues/directoryImportQueue');

// Consumer side. One job = one dataset; rows are chunked inside the job by
// importService.runBatch, so a million-row file is never a million Redis jobs.
//
// Concurrency here is how many DATASETS run at once — deliberately low, because each one is
// already streaming and writing continuously.

// Structured, batch-scoped logging. Every line carries the batch id so a single import can be
// grepped out of a busy log. Credentials are never part of a batch's loggable state.
function makeLogger(batchId) {
    const stamp = () => new Date().toISOString();
    const emit = (level, message, extra = {}) => {
        const line = { ts: stamp(), level, service: 'imperialpedia-service', component: 'directory-import', batchId, message, ...extra };
        const out = level === 'error' ? console.error : console.log;
        out(JSON.stringify(line));
    };
    return {
        debug: (m, e) => { if (process.env.DIRECTORY_IMPORT_DEBUG === 'true') emit('debug', m, e); },
        info: (m, e) => emit('info', m, e),
        warn: (m, e) => emit('warn', m, e),
        error: (m, e) => emit('error', m, e),
    };
}

async function processJob(job) {
    const { importBatchId } = job.data || {};
    if (!importBatchId) throw new Error('job is missing importBatchId');

    const logger = makeLogger(importBatchId);
    logger.info('batch job started', { attempt: job.attemptsMade + 1 });

    const batch = await importService.runBatch(db, importBatchId, {
        logger,
        chunkSize: config.directoryImport.chunkSize,
        // Surfaces progress to BullMQ so an admin polling the job sees movement on a
        // long-running import, not just "active".
        onProgress: async ({ counters }) => {
            await job.updateProgress({
                processed: counters.processed,
                created: counters.created,
                updated: counters.updated,
                failed: counters.failed,
                needsReview: counters.needs_review,
            });
        },
    });

    logger.info('batch job finished', { status: batch.status, processed: batch.processed_records });
    return {
        status: batch.status,
        processed: batch.processed_records,
        created: batch.created_records,
        updated: batch.updated_records,
        failed: batch.failed_records,
        review: batch.review_records,
    };
}

function startImportWorker() {
    const worker = new Worker(QUEUE_NAME, processJob, {
        connection: newQueueConnection(),
        concurrency: config.directoryImport.concurrency,
    });

    worker.on('failed', (job, err) => {
        console.error(JSON.stringify({
            ts: new Date().toISOString(), level: 'error', component: 'directory-import',
            batchId: job?.data?.importBatchId || null,
            message: 'batch job failed', attempt: job?.attemptsMade, error: err.message,
        }));
    });

    // Graceful shutdown: let the in-flight chunk finish and its transaction commit rather
    // than killing the process mid-write. The batch's resume offset covers whatever is left.
    const shutdown = async (signal) => {
        console.log(JSON.stringify({ ts: new Date().toISOString(), level: 'info', component: 'directory-import', message: `received ${signal}, closing worker` }));
        try {
            await worker.close();
            await db.sequelize.close();
        } finally {
            process.exit(0);
        }
    };
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

    return worker;
}

if (require.main === module) {
    startImportWorker();
    console.log(JSON.stringify({ ts: new Date().toISOString(), level: 'info', component: 'directory-import', message: `worker listening on queue "${QUEUE_NAME}"` }));
}

module.exports = { startImportWorker, processJob, makeLogger };
