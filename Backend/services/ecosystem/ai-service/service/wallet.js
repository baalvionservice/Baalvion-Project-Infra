'use strict';
// Credit wallet. Every function takes a client already inside a transaction; the caller owns
// the transaction so a reservation and the job it pays for commit or roll back together.
//
// Balance is the sum of unexpired bucket remainders. All writes first lock the user's
// wallets row, which serialises them per user and is what stops two concurrent
// reservations from both seeing the same balance.
const { insufficientCredits, conflict } = require('../utils/errors');

const SPENDABLE = 'remaining > 0 AND (expires_at IS NULL OR expires_at > now())';

async function lock(client, userId) {
    await client.query('INSERT INTO wallets (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [userId]);
    await client.query('SELECT 1 FROM wallets WHERE user_id = $1 FOR UPDATE', [userId]);
}

async function available(client, userId) {
    const { rows } = await client.query(`SELECT COALESCE(SUM(remaining), 0) AS n FROM credit_buckets WHERE user_id = $1 AND ${SPENDABLE}`, [userId]);
    return Number(rows[0].n);
}

async function writeLedger(client, entry) {
    const balance = await available(client, entry.userId);
    await client.query(
        `INSERT INTO credit_ledger (user_id, entry_type, amount, balance_after, bucket_id, reservation_id, source, reason, actor_user_id, idempotency_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [entry.userId, entry.type, entry.amount, balance, entry.bucketId || null, entry.reservationId || null,
            entry.source || null, entry.reason, entry.actorId || null, entry.idempotencyKey || null],
    );
    return balance;
}

// Idempotent on (userId, originRef): a redelivered webhook or a double-clicked coupon grants once.
async function grant(client, { userId, credits, source, expiresAt = null, originRef, reason, actorId = null }) {
    if (!Number.isInteger(credits) || credits <= 0) throw new Error('grant needs a positive integer');
    await lock(client, userId);
    const { rows } = await client.query(
        `INSERT INTO credit_buckets (user_id, source, granted, remaining, expires_at, origin_ref)
         VALUES ($1, $2, $3, $3, $4, $5) ON CONFLICT (user_id, origin_ref) DO NOTHING RETURNING id`,
        [userId, source, credits, expiresAt, originRef],
    );
    if (!rows.length) return { duplicate: true };
    const balance = await writeLedger(client, { userId, type: 'grant', amount: credits, bucketId: rows[0].id, source, reason, actorId });
    return { duplicate: false, bucketId: rows[0].id, balance };
}

// Soonest-expiring credits are spent first, so nothing lapses while longer-lived credits sit unused.
async function reserve(client, { userId, amount, reason, idempotencyKey = null }) {
    if (!Number.isInteger(amount) || amount <= 0) throw new Error('reserve needs a positive integer');
    await lock(client, userId);
    const { rows: buckets } = await client.query(
        `SELECT id, remaining, source FROM credit_buckets WHERE user_id = $1 AND ${SPENDABLE}
         ORDER BY expires_at ASC NULLS LAST, created_at ASC`,
        [userId],
    );
    const total = buckets.reduce((s, b) => s + Number(b.remaining), 0);
    if (total < amount) throw insufficientCredits(amount, total);

    const { rows: [reservation] } = await client.query(
        "INSERT INTO credit_reservations (user_id, amount, status) VALUES ($1, $2, 'held') RETURNING id",
        [userId, amount],
    );
    let left = amount;
    for (const b of buckets) {
        if (left === 0) break;
        const take = Math.min(left, Number(b.remaining));
        await client.query('UPDATE credit_buckets SET remaining = remaining - $2 WHERE id = $1', [b.id, take]);
        await client.query('INSERT INTO reservation_allocations (reservation_id, bucket_id, amount) VALUES ($1, $2, $3)', [reservation.id, b.id, take]);
        left -= take;
    }
    const balance = await writeLedger(client, { userId, type: 'reserve', amount: -amount, reservationId: reservation.id, reason, idempotencyKey });
    return { reservationId: reservation.id, balance };
}

// Keep `captured` of the hold and return the rest. Settling twice is a no-op, so a webhook and
// the poller finishing the same job cannot refund it twice.
async function settle(client, reservationId, captured, reason) {
    const { rows: [r] } = await client.query('SELECT id, user_id, amount, status FROM credit_reservations WHERE id = $1', [reservationId]);
    if (!r) throw new Error(`reservation ${reservationId} not found`);
    await lock(client, r.user_id);
    const { rows: [fresh] } = await client.query('SELECT status FROM credit_reservations WHERE id = $1 FOR UPDATE', [reservationId]);
    if (fresh.status !== 'held') return { alreadySettled: true };

    const keep = Math.max(0, Math.min(Number(r.amount), Math.floor(captured)));
    let refund = Number(r.amount) - keep;
    await client.query(
        `UPDATE credit_reservations SET status = $2, captured_amount = $3, settled_at = now() WHERE id = $1`,
        [reservationId, keep > 0 ? 'captured' : 'released', keep],
    );
    if (refund > 0) {
        const total = refund;
        // Return to the buckets drawn from last first, mirroring the order they were spent in.
        const { rows: allocs } = await client.query(
            `SELECT a.bucket_id, a.amount FROM reservation_allocations a JOIN credit_buckets b ON b.id = a.bucket_id
             WHERE a.reservation_id = $1 ORDER BY b.expires_at DESC NULLS FIRST, b.created_at DESC`,
            [reservationId],
        );
        for (const a of allocs) {
            if (refund === 0) break;
            const back = Math.min(refund, Number(a.amount));
            await client.query('UPDATE credit_buckets SET remaining = remaining + $2 WHERE id = $1', [a.bucket_id, back]);
            refund -= back;
        }
        await writeLedger(client, { userId: r.user_id, type: 'release', amount: total, reservationId, reason });
    }
    return { alreadySettled: false, captured: keep, refunded: Number(r.amount) - keep };
}

const release = (client, reservationId, reason) => settle(client, reservationId, 0, reason);

// Take back what is left of a bucket (e.g. its payment was refunded). Credits already spent stay spent.
async function revokeBucket(client, { userId, originRef, reason, actorId = null, maxCredits = null }) {
    await lock(client, userId);
    const { rows: [b] } = await client.query('SELECT id, remaining, source FROM credit_buckets WHERE user_id = $1 AND origin_ref = $2 FOR UPDATE', [userId, originRef]);
    if (!b) return { revoked: 0 };
    const take = maxCredits === null ? Number(b.remaining) : Math.min(Number(b.remaining), maxCredits);
    if (take === 0) return { revoked: 0 };
    await client.query('UPDATE credit_buckets SET remaining = remaining - $2 WHERE id = $1', [b.id, take]);
    await writeLedger(client, { userId, type: 'revoke', amount: -take, bucketId: b.id, source: b.source, reason, actorId });
    return { revoked: take };
}

// Admin correction. Positive grants an adjustment bucket; negative spends like a reservation
// that is immediately captured.
async function adjust(client, { userId, delta, reason, actorId, idempotencyKey }) {
    if (!Number.isInteger(delta) || delta === 0) throw new Error('adjust needs a non-zero integer');
    if (delta > 0) {
        return grant(client, { userId, credits: delta, source: 'adjustment', originRef: `adjust:${idempotencyKey}`, reason, actorId });
    }
    const dup = await client.query('SELECT 1 FROM credit_ledger WHERE idempotency_key = $1', [`adjust:${idempotencyKey}`]);
    if (dup.rows.length) throw conflict('This adjustment was already applied.');
    const { reservationId } = await reserve(client, { userId, amount: -delta, reason, idempotencyKey: `adjust:${idempotencyKey}` });
    await settle(client, reservationId, -delta, reason);
    await client.query(
        `INSERT INTO audit_logs (actor_user_id, action, target_type, target_id, details) VALUES ($1, 'credits.debit', 'user', $2, $3)`,
        [actorId, userId, JSON.stringify({ delta, reason, reservationId, idempotencyKey })],
    );
    return { balance: await available(client, userId) };
}

async function expireDue(client, { limit = 500 } = {}) {
    const { rows } = await client.query(
        `SELECT id, user_id FROM credit_buckets WHERE remaining > 0 AND expires_at <= now() ORDER BY expires_at LIMIT $1`,
        [limit],
    );
    let expired = 0;
    for (const row of rows) {
        await lock(client, row.user_id);
        const { rows: [b] } = await client.query('SELECT remaining, source FROM credit_buckets WHERE id = $1 FOR UPDATE', [row.id]);
        if (!b || Number(b.remaining) === 0) continue;
        await client.query('UPDATE credit_buckets SET remaining = 0 WHERE id = $1', [row.id]);
        await writeLedger(client, { userId: row.user_id, type: 'expire', amount: -Number(b.remaining), bucketId: row.id, source: b.source, reason: 'Credits expired' });
        expired += 1;
    }
    return expired;
}

async function summary(q, userId) {
    const { rows } = await q.query(
        `SELECT source, SUM(remaining)::bigint AS remaining, MIN(expires_at) FILTER (WHERE remaining > 0) AS next_expiry
         FROM credit_buckets WHERE user_id = $1 AND ${SPENDABLE} GROUP BY source`,
        [userId],
    );
    const bySource = Object.fromEntries(rows.map((r) => [r.source, Number(r.remaining)]));
    const nextExpiry = rows.map((r) => r.next_expiry).filter(Boolean).sort((a, b) => a - b)[0] || null;
    const { rows: [held] } = await q.query("SELECT COALESCE(SUM(amount), 0)::bigint AS n FROM credit_reservations WHERE user_id = $1 AND status = 'held'", [userId]);
    return {
        available: Object.values(bySource).reduce((s, n) => s + n, 0),
        held: Number(held.n),
        bySource,
        nextExpiry,
    };
}

module.exports = { lock, available, grant, reserve, settle, release, revokeBucket, adjust, expireDue, summary };
