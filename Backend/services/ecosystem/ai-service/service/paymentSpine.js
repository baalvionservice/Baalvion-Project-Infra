'use strict';
// Reports Baalvion AI payments to the group payment spine, which feeds admin.baalvion.com.
//
// The worker drains captured payments that have not been reported yet, so a crash between our
// commit and the report cannot lose one: it stays pending and is retried. recordCapture is
// idempotent on (paymentId, transactionId), so a retry after a lost acknowledgement is harmless.
//
// Refunds are not reported: the spine's state machine has no refund state yet. Refunds stay
// authoritative in ai.payments and the credit ledger (see docs/adr/0007).
const db = require('../db/pool');

const SITE_ID = 'ai';
const railFor = (provider) => (String(provider || '').toLowerCase() === 'razorpay' ? 'razorpay' : undefined);

const isEnabled = () => process.env.PAYMENT_SPINE === 'true';

let _spine = null;
function spine() {
    if (!_spine) {
        const { createPaymentSpine } = require('@baalvion/payment-consistency');
        _spine = createPaymentSpine({ pool: db.pool, siteId: SITE_ID, railFor });
    }
    return _spine;
}

const MAX_BACKOFF_SEC = 3600;

async function reportPending({ limit = 50, spineImpl } = {}) {
    if (!spineImpl && !isEnabled()) return { reported: 0, failed: 0 };
    const s = spineImpl || spine();
    const { rows } = await db.query(
        `SELECT p.id, p.user_id, p.provider, p.provider_payment_id, p.purpose, p.reference, p.amount_minor, p.currency, p.created_at,
                p.spine_attempts, u.platform_subject
         FROM payments p JOIN users u ON u.id = p.user_id
         WHERE p.spine_reported_at IS NULL AND p.status IN ('captured', 'partially_refunded', 'refunded')
           AND p.provider_payment_id IS NOT NULL
           AND (p.spine_attempts = 0 OR p.updated_at < now() - make_interval(secs => LEAST($2::int, 30 * power(2, p.spine_attempts)::int)))
         ORDER BY p.created_at LIMIT $1`,
        [limit, MAX_BACKOFF_SEC],
    );
    let reported = 0;
    let failed = 0;
    for (const p of rows) {
        try {
            await s.recordCapture({
                // Namespaced: pcl.payment_state is keyed by payment id alone across every site.
                paymentId: `ai:${p.id}`,
                provider: p.provider,
                transactionId: p.provider_payment_id,
                amountMinor: String(p.amount_minor),
                currency: p.currency.trim(),
                tenantId: SITE_ID,
                orderRef: `${p.purpose}:${p.reference}`,
                occurredAt: p.created_at,
                customer: { authUserId: p.platform_subject, siteCustomerId: p.user_id },
            });
            await db.query('UPDATE payments SET spine_reported_at = now(), spine_last_error = NULL WHERE id = $1', [p.id]);
            reported += 1;
        } catch (err) {
            failed += 1;
            await db.query(
                'UPDATE payments SET spine_attempts = spine_attempts + 1, spine_last_error = $2, updated_at = now() WHERE id = $1',
                [p.id, String(err.message).slice(0, 500)],
            );
            console.error(JSON.stringify({ evt: 'payment_spine.report_failed', paymentId: p.id, msg: err.message }));
        }
    }
    return { reported, failed };
}

// Each service drains its own pcl outbox onto the event stream.
let _relay = null;
function startRelay() {
    if (!isEnabled() || _relay) return _relay;
    try {
        const Redis = require('ioredis');
        const { createPaymentOutboxRelay } = require('@baalvion/payment-consistency');
        const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', { lazyConnect: true, maxRetriesPerRequest: null });
        const log = (level) => (o, m) => console[level](JSON.stringify({ evt: `payment_outbox.${level}`, msg: m, ...o }));
        _relay = createPaymentOutboxRelay({ pool: db.pool, redis, logger: { error: log('error'), warn: log('warn'), info: log('info'), debug: () => {} } });
        _relay.start();
    } catch (err) {
        // The outbox is durable; payments drain once the relay is fixed.
        console.error(JSON.stringify({ evt: 'payment_outbox.start_failed', msg: err.message }));
        _relay = null;
    }
    return _relay;
}

async function stopRelay() {
    if (_relay) { await _relay.stop().catch(() => {}); _relay = null; }
}

async function pendingCount() {
    const { rows: [r] } = await db.query(
        `SELECT COUNT(*)::int AS n, MIN(created_at) AS oldest FROM payments
         WHERE spine_reported_at IS NULL AND status IN ('captured', 'partially_refunded', 'refunded')`,
    );
    return { pending: r.n, oldest: r.oldest };
}

module.exports = { SITE_ID, railFor, isEnabled, reportPending, startRelay, stopRelay, pendingCount };
