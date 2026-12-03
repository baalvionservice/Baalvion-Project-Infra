'use strict';
const { createPaymentSpine } = require('@baalvion/payment-consistency');
const { db, resetSchema, makeUser } = require('./helpers');
const paymentSpine = require('../service/paymentSpine');

const ids = [];

beforeAll(resetSchema);
afterAll(async () => {
    // pcl is shared with other services in the local database; remove only what this suite wrote.
    const keys = ids.map((id) => `ai:${id}`);
    for (const k of keys) await db.query(`DELETE FROM pcl.payment_outbox WHERE payload LIKE '%"paymentId":"' || $1 || '"%'`, [k]);
    await db.query('DELETE FROM pcl.payment_inbox WHERE payment_id = ANY($1)', [keys]);
    await db.query('DELETE FROM pcl.payment_state WHERE payment_id = ANY($1)', [keys]);
    await db.pool.end();
});

async function capturedPayment(subject, amount = 29900) {
    const userId = await makeUser(subject);
    const { rows: [p] } = await db.query(
        `INSERT INTO payments (user_id, provider, purpose, reference, provider_order_id, provider_payment_id, amount_minor, currency, status, credits_granted)
         VALUES ($1, 'razorpay', 'credit_pack', 'pack_500', $2, $3, $4, 'INR', 'captured', 500) RETURNING id`,
        [userId, `order_${Math.random()}`, `pay_${Math.random().toString(36).slice(2)}`, amount],
    );
    ids.push(p.id);
    return p.id;
}

test('a captured payment reaches the group spine as site ai, once', async () => {
    const id = await capturedPayment('spine-user-1');
    const spine = createPaymentSpine({ pool: db.pool, siteId: 'ai', railFor: paymentSpine.railFor });

    expect(await paymentSpine.reportPending({ spineImpl: spine })).toEqual({ reported: 1, failed: 0 });
    expect(await paymentSpine.reportPending({ spineImpl: spine })).toEqual({ reported: 0, failed: 0 });

    const { rows: [state] } = await db.query('SELECT state, site_id, tenant_id, rail, amount_minor, currency FROM pcl.payment_state WHERE payment_id = $1', [`ai:${id}`]);
    expect(state).toMatchObject({ state: 'CAPTURED', site_id: 'ai', tenant_id: 'ai', rail: 'razorpay', currency: 'INR' });
    expect(Number(state.amount_minor)).toBe(29900);

    const { rows: [outbox] } = await db.query("SELECT COUNT(*)::int AS n FROM pcl.payment_outbox WHERE payload LIKE '%' || $1 || '%'", [`ai:${id}`]);
    expect(outbox.n).toBeGreaterThan(0);
});

test('a spine failure leaves the payment pending with the reason, to be retried', async () => {
    const id = await capturedPayment('spine-user-2', 99900);
    const broken = { recordCapture: async () => { throw new Error('spine down'); } };
    expect(await paymentSpine.reportPending({ spineImpl: broken })).toEqual({ reported: 0, failed: 1 });
    const { rows: [p] } = await db.query('SELECT spine_reported_at, spine_attempts, spine_last_error FROM payments WHERE id = $1', [id]);
    expect(p).toMatchObject({ spine_reported_at: null, spine_attempts: 1, spine_last_error: 'spine down' });
    // Backed off: an immediate second pass does not hammer the spine.
    expect(await paymentSpine.reportPending({ spineImpl: broken })).toEqual({ reported: 0, failed: 0 });
    expect((await paymentSpine.pendingCount()).pending).toBeGreaterThanOrEqual(1);
});
