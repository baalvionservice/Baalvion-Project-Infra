'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { db, isDatabaseAvailable, cleanupProvider, ensureTestProvider } = require('./helpers/testDb');

// Queue + worker integration against real Redis and Postgres. Proves the piece a unit test
// cannot: that a job carrying only a batch id causes the dataset on disk to be imported.

const PROVIDER = 'test-queue-provider';
const QUEUE_NAME = `directory-import-test-${process.pid}`;
process.env.DIRECTORY_IMPORT_QUEUE = QUEUE_NAME;

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let available = false;
let redisAvailable = false;
let Queue; let Worker; let newQueueConnection;
let importService;
let sourceDir;

test('setup: postgres + redis reachable', async (t) => {
    available = await isDatabaseAvailable();
    if (!available) return t.skip('no local Postgres');

    ({ Queue, Worker } = require('bullmq'));
    ({ newQueueConnection } = require('../../config/redisClient'));
    importService = require('../../service/directory/importService');

    try {
        const probe = newQueueConnection();
        await probe.ping();
        await probe.quit();
        redisAvailable = true;
    } catch {
        return t.skip('no local Redis');
    }

    // Real CSV on disk inside a sandboxed import directory — the worker resolves it exactly
    // as it would in production.
    sourceDir = fs.mkdtempSync(path.join(os.tmpdir(), 'queue-imports-'));
    process.env.DIRECTORY_IMPORT_SOURCE_DIR = sourceDir;
    fs.writeFileSync(path.join(sourceDir, 'austin.csv'),
        'external_id,name,country,state,city,address,phone\n' +
        'q-1,Queue Test Alpha,United States,Texas,Austin,1 Queue St,+1 512 555 0301\n' +
        'q-2,Queue Test Beta,United States,Texas,Austin,2 Queue St,+1 512 555 0302\n' +
        'q-3,Queue Test Gamma,United States,Texas,Austin,3 Queue St,+1 512 555 0303\n',
        'utf8');

    await cleanupProvider(PROVIDER);
    await ensureTestProvider(PROVIDER);
});

test('a job carrying only a batch id imports the dataset from disk', async (t) => {
    if (!available || !redisAvailable) return t.skip('infrastructure unavailable');

    const batch = await db.DirectoryImportBatch.create({
        source_type: 'csv',
        source_provider: PROVIDER,
        source_name: 'austin.csv',
        idempotency_key: `queue-test-${Date.now()}`,
        status: 'queued',
        source_config: { format: 'csv', path: 'austin.csv', hasHeader: true, columnMapping: {} },
    });

    const { jobIdFor } = require('../../queues/directoryImportQueue');
    // Connections are held explicitly: BullMQ does not close an ioredis client it was
    // handed, so without quitting these the test runner never exits.
    const queueConn = newQueueConnection();
    const workerConn = newQueueConnection();
    const queue = new Queue(QUEUE_NAME, { connection: queueConn });
    await queue.add('import-batch', { importBatchId: batch.id }, { jobId: jobIdFor(batch.id) });

    // The payload must be the id and nothing else — dataset content in Redis would blow the
    // job size limit and duplicate the source of truth.
    const queued = await queue.getJob(jobIdFor(batch.id));
    assert.deepEqual(Object.keys(queued.data), ['importBatchId']);

    const progressSeen = [];
    let worker = null;
    try {
    worker = new Worker(QUEUE_NAME, async (job) => {
        return importService.runBatch(db, job.data.importBatchId, {
            logger: { debug() {}, info() {}, warn() {}, error() {} },
            chunkSize: 2,
            onProgress: async ({ counters }) => {
                progressSeen.push(counters.processed);
                await job.updateProgress({ processed: counters.processed });
            },
        });
    }, { connection: workerConn, concurrency: 1 });

    await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('worker did not finish in time')), 30000);
        worker.on('completed', () => { clearTimeout(timer); resolve(); });
        worker.on('failed', (job, err) => { clearTimeout(timer); reject(err); });
    });

    await batch.reload();
    assert.equal(batch.status, 'completed');
    assert.equal(batch.processed_records, 3);
    assert.equal(batch.created_records, 3);
    assert.ok(progressSeen.length >= 2, 'progress must be reported per chunk, not only at the end');

    const businesses = await db.DirectoryBusiness.findAll({ where: { source_provider: PROVIDER } });
    assert.equal(businesses.length, 3);
    assert.ok(businesses.every((b) => b.status === 'draft'));

    } finally {
        // Graceful close, in a finally so a failed assertion cannot leave connections open
        // and hang the test runner.
        if (worker) await worker.close();
        await queue.obliterate({ force: true }).catch(() => {});
        await queue.close();
        await queueConn.quit().catch(() => {});
        await workerConn.quit().catch(() => {});
    }
});

test('teardown', async (t) => {
    if (!available) return t.skip('no database');
    await cleanupProvider(PROVIDER);
    if (sourceDir) fs.rmSync(sourceDir, { recursive: true, force: true });
    await db.sequelize.close();
});
