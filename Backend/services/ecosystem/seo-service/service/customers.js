'use strict';
/** What the company running the service sees about its customers. Never their website data. */
const { pool, systemTransaction } = require('../db');
const config = require('../config/appConfig');
const billing = require('./billing');
const { PAID, PERIODS } = require('./plans');
const { AppError, conflict, notFound } = require('../utils/errors');

const DAY = 24 * 60 * 60 * 1000;

async function list() {
    const workspaces = (await pool.query(
        `SELECT w.id, w.name, w.plan, w.plan_until AS "until", w.created_at AS "createdAt",
                (SELECT email FROM members m WHERE m.workspace_id = w.id AND m.user_id = w.created_by) AS owner,
                (SELECT count(*)::int FROM sites s WHERE s.workspace_id = w.id) AS sites,
                (SELECT count(*)::int FROM members m WHERE m.workspace_id = w.id AND m.active) AS people,
                (SELECT max(a.created_at) FROM audits a JOIN sites s ON s.id = a.site_id WHERE s.workspace_id = w.id) AS "lastAudit"
         FROM workspaces w WHERE NOT w.internal ORDER BY w.created_at DESC LIMIT 500`,
    )).rows;
    const orders = (await pool.query(
        `SELECT o.id, w.name AS customer, o.plan, o.period, o.charge_minor::text AS "chargeMinor", o.charge_currency AS currency,
                o.provider, o.status, o.note, o.created_at AS "createdAt", o.paid_at AS "paidAt",
                o.status = 'paid' AND o.payment_id IS NOT NULL AS refundable,
                -- The published rule: a first purchase, within seven days.
                o.status = 'paid' AND o.paid_at > now() - interval '7 days' AND NOT EXISTS (
                    SELECT 1 FROM billing_orders p WHERE p.workspace_id = o.workspace_id AND p.id <> o.id
                    AND p.status IN ('paid', 'refunded') AND p.paid_at < o.paid_at) AS "withinRule"
         FROM billing_orders o JOIN workspaces w ON w.id = o.workspace_id ORDER BY o.created_at DESC LIMIT 200`,
    )).rows;
    const totals = (await pool.query(
        `SELECT charge_currency AS currency, count(*)::int AS payments, sum(charge_minor)::text AS "minor"
         FROM billing_orders WHERE status = 'paid' AND paid_at > now() - interval '30 days' GROUP BY charge_currency ORDER BY charge_currency`,
    )).rows;
    return { workspaces, orders, last30Days: totals };
}

/** Takes back the time an order bought, valued at the plan now running. */
function withoutOrder(current, order, now) {
    if (current.plan === 'free' || !current.until) return null;
    const weight = current.plan === order.plan ? 1 : PAID[order.plan].monthCents / PAID[current.plan].monthCents;
    const until = new Date(new Date(current.until).getTime() - PERIODS[order.period].days * DAY * weight);
    return until > now ? until : now;
}

async function refund(orderId, userId, fetcher = fetch) {
    // Claimed first, so two people pressing the button cannot send two refunds.
    const order = (await pool.query(
        `UPDATE billing_orders SET status = 'refunding', refunded_by = $2 WHERE id = $1 AND status = 'paid' AND payment_id IS NOT NULL
         RETURNING id, workspace_id AS "workspaceId", plan, period, payment_id AS "paymentId"`, [orderId, userId],
    )).rows[0];
    if (!order) {
        const found = await pool.query('SELECT status FROM billing_orders WHERE id = $1', [orderId]);
        if (!found.rowCount) throw notFound('Payment');
        throw conflict(`This payment cannot be refunded from here (state: ${found.rows[0].status}).`);
    }
    let response;
    try {
        response = await fetcher(`${config.billing.serviceUrl}/v1/gateway/payments/${encodeURIComponent(order.paymentId)}/refund?site=${encodeURIComponent(config.billing.siteSlug)}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'idempotency-key': `rankdesk-refund:${order.id}`, 'x-internal-secret': config.billing.secret, 'x-internal-service': 'seo-service' },
            body: '{}',
            signal: AbortSignal.timeout(30_000),
        });
    } catch {
        // No answer is not a refusal: the money may have moved. Left marked for a person to check.
        await pool.query("UPDATE billing_orders SET note = 'refund sent, no answer: check the payment panel before doing anything' WHERE id = $1", [order.id]);
        throw new AppError('REFUND_UNKNOWN', 'No answer from the payment service. Check the payment panel before trying again.', 502);
    }
    if (!response.ok) {
        await pool.query("UPDATE billing_orders SET status = 'paid', note = $2 WHERE id = $1", [order.id, `refund refused (${response.status})`]);
        throw new AppError('REFUND_REFUSED', 'The payment service refused the refund. Nothing changed.', 502);
    }
    await systemTransaction(async (db) => {
        const current = (await db.query('SELECT plan, plan_until AS "until" FROM workspaces WHERE id = $1 FOR UPDATE', [order.workspaceId])).rows[0];
        const until = withoutOrder(current, order, new Date());
        if (until) await db.query('UPDATE workspaces SET plan_until = $2 WHERE id = $1', [order.workspaceId, until]);
        await db.query("UPDATE billing_orders SET status = 'refunded', refunded_at = now(), note = NULL WHERE id = $1", [order.id]);
    });
    await billing.expire();
    return list();
}

module.exports = { list, refund, withoutOrder };
