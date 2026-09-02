'use strict';

const crypto = require('node:crypto');
const { Op } = require('sequelize');

// Worker coordination for import batches.
//
// A LEASE, not a lock. The distinction matters operationally: a lock held by a worker that
// was OOM-killed is held forever, and the only recovery is a human clearing a flag in the
// database. A lease expires, so the same crash self-heals — another worker picks the batch
// up once the lease lapses and resumes from the committed checkpoint.
//
// The claim is a single conditional UPDATE. Two workers racing for one batch both run the
// same statement; Postgres serialises them and exactly one sees a row count of 1. There is no
// read-then-write window for the other to slip through.

// Long enough to survive a slow chunk, short enough that a dead worker's batch is picked up
// promptly. Renewed after every chunk, so a healthy worker never lets it lapse.
const LEASE_TTL_MS = Number(process.env.DIRECTORY_IMPORT_LEASE_TTL_MS || 120_000);

/** Identifies a worker process. Includes the pid so a stuck lease can be traced to a process. */
function newLeaseId() {
    return `${process.pid}-${crypto.randomBytes(8).toString('hex')}`;
}

/**
 * Attempts to claim a batch.
 *
 * The WHERE clause is the whole mechanism: it matches only batches that are unleased, whose
 * lease has expired, or that this worker already holds. A batch actively leased by a live
 * worker matches nothing, so the claim returns false rather than stealing it.
 */
async function claim(db, batchId, leaseId, { ttlMs = LEASE_TTL_MS } = {}) {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlMs);

    const [affected] = await db.DirectoryImportBatch.update(
        { worker_lease_id: leaseId, worker_lease_expires_at: expiresAt },
        {
            where: {
                id: batchId,
                [Op.or]: [
                    { worker_lease_id: null },
                    { worker_lease_expires_at: { [Op.lt]: now } },
                    { worker_lease_id: leaseId }, // re-entrant: our own lease
                ],
            },
        },
    );
    return affected === 1;
}

/**
 * Extends a lease we already hold.
 *
 * Scoped to `worker_lease_id` so a worker whose lease already expired and was taken by
 * another process cannot renew its way back in and start writing alongside the new owner.
 * A false return means "you no longer own this batch" and the caller must stop.
 */
async function renew(db, batchId, leaseId, { ttlMs = LEASE_TTL_MS } = {}) {
    const [affected] = await db.DirectoryImportBatch.update(
        { worker_lease_expires_at: new Date(Date.now() + ttlMs) },
        { where: { id: batchId, worker_lease_id: leaseId } },
    );
    return affected === 1;
}

/** Releases a lease on clean exit, so the next worker does not wait out the TTL. */
async function release(db, batchId, leaseId) {
    const [affected] = await db.DirectoryImportBatch.update(
        { worker_lease_id: null, worker_lease_expires_at: null },
        { where: { id: batchId, worker_lease_id: leaseId } },
    );
    return affected === 1;
}

/** True when this worker still owns the batch. Checked between chunks. */
async function holds(db, batchId, leaseId) {
    const count = await db.DirectoryImportBatch.count({
        where: {
            id: batchId,
            worker_lease_id: leaseId,
            worker_lease_expires_at: { [Op.gt]: new Date() },
        },
    });
    return count === 1;
}

/**
 * Batches abandoned by a crashed worker: mid-run, with a lapsed lease.
 *
 * Used by a supervisor to requeue them. They are NOT reset — the checkpoint is what makes
 * resumption cheap, and clearing it would replay work that already committed.
 */
async function findAbandoned(db, { limit = 25 } = {}) {
    return db.DirectoryImportBatch.findAll({
        where: {
            status: ['processing', 'pausing'],
            worker_lease_id: { [Op.ne]: null },
            worker_lease_expires_at: { [Op.lt]: new Date() },
        },
        order: [['started_at', 'ASC']],
        limit,
    });
}

module.exports = { LEASE_TTL_MS, newLeaseId, claim, renew, release, holds, findAbandoned };
