'use strict';
const { db, resetSchema, makeUser } = require('./helpers');
const wallet = require('../service/wallet');

beforeAll(resetSchema);
afterAll(() => db.pool.end());

const balance = (userId) => db.tx((c) => wallet.available(c, userId));

test('grant is idempotent on origin ref', async () => {
    const u = await makeUser();
    const first = await db.tx((c) => wallet.grant(c, { userId: u, credits: 100, source: 'purchase', originRef: 'pay:1', reason: 'pack' }));
    const again = await db.tx((c) => wallet.grant(c, { userId: u, credits: 100, source: 'purchase', originRef: 'pay:1', reason: 'pack' }));
    expect(first.duplicate).toBe(false);
    expect(again.duplicate).toBe(true);
    expect(await balance(u)).toBe(100);
});

test('concurrent reservations never overdraw', async () => {
    const u = await makeUser();
    await db.tx((c) => wallet.grant(c, { userId: u, credits: 50, source: 'purchase', originRef: 'pay:c', reason: 'pack' }));
    const attempts = Array.from({ length: 20 }, () => db.tx((c) => wallet.reserve(c, { userId: u, amount: 7, reason: 'job' })).then(() => 'ok', (e) => e.code));
    const results = await Promise.all(attempts);
    expect(results.filter((r) => r === 'ok')).toHaveLength(7);
    expect(results.filter((r) => r === 'INSUFFICIENT_CREDITS')).toHaveLength(13);
    expect(await balance(u)).toBe(1);
    const { rows } = await db.query('SELECT MIN(remaining) AS m FROM credit_buckets WHERE user_id = $1', [u]);
    expect(Number(rows[0].m)).toBeGreaterThanOrEqual(0);
});

test('spends soonest-expiring bucket first and refunds back to it', async () => {
    const u = await makeUser();
    const soon = new Date(Date.now() + 86_400_000);
    await db.tx((c) => wallet.grant(c, { userId: u, credits: 10, source: 'promotional', originRef: 'promo', expiresAt: soon, reason: 'promo' }));
    await db.tx((c) => wallet.grant(c, { userId: u, credits: 10, source: 'purchase', originRef: 'pay:x', reason: 'pack' }));
    const { reservationId } = await db.tx((c) => wallet.reserve(c, { userId: u, amount: 12, reason: 'job' }));
    let s = await db.tx((c) => wallet.summary(c, u));
    expect(s.bySource.promotional ?? 0).toBe(0);
    expect(s.bySource.purchase).toBe(8);
    expect(s.held).toBe(12);

    // Job cost 9 of the 12 held. 3 go back: the 2 drawn from purchase, then 1 to the promo bucket.
    await db.tx((c) => wallet.settle(c, reservationId, 9, 'done'));
    s = await db.tx((c) => wallet.summary(c, u));
    expect(s.bySource.purchase).toBe(10);
    expect(s.bySource.promotional).toBe(1);
    expect(s.available).toBe(11);
    expect(s.held).toBe(0);
});

test('settling twice refunds once', async () => {
    const u = await makeUser();
    await db.tx((c) => wallet.grant(c, { userId: u, credits: 20, source: 'purchase', originRef: 'pay:t', reason: 'pack' }));
    const { reservationId } = await db.tx((c) => wallet.reserve(c, { userId: u, amount: 20, reason: 'job' }));
    const both = await Promise.all([
        db.tx((c) => wallet.release(c, reservationId, 'failed')),
        db.tx((c) => wallet.release(c, reservationId, 'failed')),
    ]);
    expect(both.filter((r) => r.alreadySettled)).toHaveLength(1);
    expect(await balance(u)).toBe(20);
});

test('expired credits are not spendable and are swept into the ledger', async () => {
    const u = await makeUser();
    await db.tx((c) => wallet.grant(c, { userId: u, credits: 5, source: 'promotional', originRef: 'old', expiresAt: new Date(Date.now() - 1000), reason: 'promo' }));
    expect(await balance(u)).toBe(0);
    await expect(db.tx((c) => wallet.reserve(c, { userId: u, amount: 1, reason: 'job' }))).rejects.toMatchObject({ code: 'INSUFFICIENT_CREDITS' });
    await db.tx((c) => wallet.expireDue(c));
    const { rows } = await db.query("SELECT amount FROM credit_ledger WHERE user_id = $1 AND entry_type = 'expire'", [u]);
    expect(rows.map((r) => Number(r.amount))).toEqual([-5]);
});

test('revoking a refunded purchase takes only what is left', async () => {
    const u = await makeUser();
    await db.tx((c) => wallet.grant(c, { userId: u, credits: 30, source: 'purchase', originRef: 'pay:r', reason: 'pack' }));
    const { reservationId } = await db.tx((c) => wallet.reserve(c, { userId: u, amount: 25, reason: 'job' }));
    await db.tx((c) => wallet.settle(c, reservationId, 25, 'done'));
    const r = await db.tx((c) => wallet.revokeBucket(c, { userId: u, originRef: 'pay:r', reason: 'refund' }));
    expect(r.revoked).toBe(5);
    expect(await balance(u)).toBe(0);
});

test('admin debit is idempotent', async () => {
    const u = await makeUser();
    await db.tx((c) => wallet.grant(c, { userId: u, credits: 40, source: 'purchase', originRef: 'pay:a', reason: 'pack' }));
    await db.tx((c) => wallet.adjust(c, { userId: u, delta: -15, reason: 'chargeback', actorId: null, idempotencyKey: 'k1' }));
    await expect(db.tx((c) => wallet.adjust(c, { userId: u, delta: -15, reason: 'chargeback', actorId: null, idempotencyKey: 'k1' }))).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await balance(u)).toBe(25);
});

test('ledger rows cannot be edited or deleted', async () => {
    await expect(db.query('UPDATE credit_ledger SET amount = 1')).rejects.toThrow(/append-only/);
    await expect(db.query('DELETE FROM credit_ledger')).rejects.toThrow(/append-only/);
});
