'use strict';

const { Queue } = require('bullmq');
const config = require('./../config/appConfig');
const { newQueueConnection } = require('../config/redisClient');

// Producer side of the import queue.
//
// A job payload is ONLY { importBatchId }. The dataset itself — path, column mapping,
// options — lives on the batch row. Putting file content in Redis would blow the job size
// limit, duplicate the source of truth, and make a retry replay stale configuration.

const QUEUE_NAME = config.directoryImport.queueName;

let queue = null;

function getQueue() {
    if (!queue) {
        queue = new Queue(QUEUE_NAME, {
            connection: newQueueConnection(),
            defaultJobOptions: {
                attempts: config.directoryImport.maxAttempts,
                backoff: { type: 'exponential', delay: config.directoryImport.backoffMs },
                // Keep a bounded history: enough to debug, not enough to fill Redis.
                removeOnComplete: { count: 100 },
                removeOnFail: { count: 500 },
            },
        });
    }
    return queue;
}

/**
 * Enqueues a batch. The batch id doubles as the BullMQ job id, so a duplicate submission
 * collides with the existing job instead of scheduling the same dataset twice.
 */
// BullMQ rejects custom job ids containing ':' (it is the delimiter in its own Redis key
// scheme), so the prefix uses a hyphen.
const jobIdFor = (batchId) => `batch-${batchId}`;

async function enqueueBatch(batchId) {
    return getQueue().add('import-batch', { importBatchId: batchId }, { jobId: jobIdFor(batchId) });
}

async function getJobState(batchId) {
    const job = await getQueue().getJob(jobIdFor(batchId));
    if (!job) return null;
    return { id: job.id, state: await job.getState(), attemptsMade: job.attemptsMade, failedReason: job.failedReason || null };
}

/**
 * Removes a not-yet-running job. A job already in progress cannot be yanked out from under
 * the worker — that path goes through cooperative cancellation on the batch row instead.
 */
async function removeQueuedJob(batchId) {
    const job = await getQueue().getJob(jobIdFor(batchId));
    if (!job) return false;
    const state = await job.getState();
    if (state === 'active') return false;
    await job.remove();
    return true;
}

async function closeQueue() {
    if (queue) {
        await queue.close();
        queue = null;
    }
}

module.exports = { QUEUE_NAME, jobIdFor, getQueue, enqueueBatch, getJobState, removeQueuedJob, closeQueue };
