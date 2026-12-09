'use strict';
/**
 * Plans are bought through the central payment service. We send what a plan costs, never anything
 * the browser says it costs, and a plan starts only when that service calls back to say the money
 * arrived. Provider keys live there, not here.
 */
const { createHash, timingSafeEqual } = require('node:crypto');
const { pool, query, systemTransaction, currentWorkspace } = require('../db');
const config = require('../config/appConfig');
const { PAID, PERIODS, free, paidPlan, priceCents } = require('./plans');
const spine = require('./paymentSpine');
const { AppError, badRequest, forbidden } = require('../utils/errors');

const unavailable = (message) => new AppError('PAYMENTS_UNAVAILABLE', message, 503);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = 24 * 60 * 60 * 1000;

/** Providers switched on here, each with the currency it will charge in. */
function providers() {
    const { providers: on, inrProviders, usdInrRate, secret, serviceUrl } = config.billing;
    if (!secret || !serviceUrl) return [];
    return on.filter((p) => !inrProviders.includes(p) || usdInrRate > 0)
        .map((id) => ({ id, currency: inrProviders.includes(id) ? 'INR' : 'USD' }));
}

const charge = (usdCents, currency) => (currency === 'INR' ? Math.round(usdCents * config.billing.usdInrRate) : usdCents);

const plans = () => [['free', free()], ...Object.entries(PAID)].map(([key, p]) => ({
    key, label: p.label, sites: p.sites, pages: p.pages, auditsPerDay: p.auditsPerDay, leadsPerMonth: p.leadsPerMonth,
    prices: key === 'free' ? null : Object.fromEntries(Object.keys(PERIODS).map((period) => [period, priceCents(key, period)])),
}));

async function overview() {
    const { id, internal } = currentWorkspace();
    const { rows } = await query('SELECT plan, plan_until AS "until" FROM workspaces WHERE id = $1', [id]);
    const orders = (await query(
        `SELECT id, plan, period, charge_minor::text AS "chargeMinor", charge_currency AS currency, provider, status,
                created_at AS "createdAt", paid_at AS "paidAt", access_until AS "accessUntil"
         FROM billing_orders ORDER BY created_at DESC LIMIT 50`,
    )).rows;
    const offered = providers();
    return {
        current: rows[0],
        canBuy: !internal && offered.length > 0,
        providers: offered,
        plans: plans(),
        orders,
    };
}

/** Which plan changes are allowed: a longer stay or a bigger plan, never a smaller one mid-term. */
function checkChange(current, plan) {
    const running = current.plan !== 'free' && current.until && new Date(current.until) > new Date();
    if (running && PAID[current.plan] && PAID[plan].monthCents < PAID[current.plan].monthCents) {
        throw badRequest(`Your ${PAID[current.plan].label} plan is still running. You can move to a smaller plan when it ends.`);
    }
}

async function checkout({ plan, period, provider }, { userId, email }, fetcher = fetch) {
    const { id: workspaceId, internal } = currentWorkspace();
    if (internal) throw forbidden('The company workspace does not buy plans.');
    if (!paidPlan(plan) || !Object.hasOwn(PERIODS, period)) throw badRequest('That plan does not exist.');
    const chosen = providers().find((p) => p.id === provider);
    if (!chosen) throw unavailable('Payments are not switched on yet.');
    if (!email) throw forbidden('Confirm your email address first.');
    checkChange((await query('SELECT plan, plan_until AS "until" FROM workspaces WHERE id = $1', [workspaceId])).rows[0], plan);

    const usd = priceCents(plan, period);
    const amount = charge(usd, chosen.currency);
    const order = (await pool.query(
        `INSERT INTO billing_orders (workspace_id, plan, period, usd_cents, charge_minor, charge_currency, provider, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [workspaceId, plan, period, usd, amount, chosen.currency, chosen.id, userId],
    )).rows[0];

    const fail = async (note) => pool.query("UPDATE billing_orders SET status = 'failed', note = $2 WHERE id = $1 AND status = 'created'", [order.id, note]);
    let response;
    try {
        response = await fetcher(`${config.billing.serviceUrl}/v1/gateway/payments?site=${encodeURIComponent(config.billing.siteSlug)}`, {
            method: 'POST',
            headers: {
                'content-type': 'application/json', 'idempotency-key': `rankdesk:${order.id}`,
                'x-internal-secret': config.billing.secret, 'x-internal-service': 'seo-service',
            },
            body: JSON.stringify({
                provider: chosen.id, method: 'CARD', amount, currency: chosen.currency, orderRef: `rankdesk_${order.id}`,
                customer: { email, firstname: email.split('@')[0].slice(0, 40) },
                // PayPal sends the buyer away and back; the others ignore these.
                metadata: { fulfillTarget: 'rankdesk', orderId: order.id, returnUrl: `${config.email.appUrl}/billing?paid=check&provider=${chosen.id}`, cancelUrl: `${config.email.appUrl}/billing` },
            }),
            signal: AbortSignal.timeout(20_000),
        });
    } catch {
        await fail('payment service unreachable');
        throw unavailable('The payment service cannot be reached. Nothing was charged.');
    }
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body.providerRef) {
        await fail(`payment service answered ${response.status}`);
        throw unavailable('The payment could not be started. Nothing was charged.');
    }
    if (chosen.id === 'paypal' && !config.email.appUrl) {
        await fail('SEO_APP_URL is not set');
        throw unavailable('PayPal needs the web address of this site to be set. Nothing was charged.');
    }
    // A made-up order from a provider in test mode can never be paid, so say so instead.
    if (/mock/i.test(body.providerRef)) {
        await fail('provider in mock mode');
        throw unavailable('This payment method is not set up with real keys yet.');
    }
    await pool.query('UPDATE billing_orders SET provider_ref = $2, payment_id = $3 WHERE id = $1', [order.id, body.providerRef, body.id ? String(body.id) : null]);
    return { orderId: order.id, provider: chosen.id, providerOrderId: body.providerRef, amount, currency: chosen.currency, clientParams: body.clientParams || {} };
}

/**
 * The buyer is back from PayPal. Ask the central service to capture the approved order; the plan
 * itself still starts only when that service calls /fulfill. Safe to repeat.
 */
async function paypalReturn(providerOrderId, fetcher = fetch) {
    const order = (await query(
        "SELECT id FROM billing_orders WHERE provider = 'paypal' AND provider_ref = $1 AND status IN ('created', 'paid')", [String(providerOrderId).slice(0, 64)],
    )).rows[0];
    if (!order) throw badRequest('That payment is not one of this workspace’s.');
    let response;
    try {
        response = await fetcher(`${config.billing.serviceUrl}/v1/gateway/payments/by-ref/paypal/${encodeURIComponent(providerOrderId)}/capture?site=${encodeURIComponent(config.billing.siteSlug)}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-internal-secret': config.billing.secret, 'x-internal-service': 'seo-service' },
            body: '{}',
            signal: AbortSignal.timeout(40_000),
        });
    } catch {
        throw unavailable('The payment service cannot be reached. If PayPal took the money, the plan will still start when it confirms.');
    }
    if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw unavailable(response.status === 409 && /not approved/i.test(String(body.message)) ? 'PayPal has not been approved yet.' : 'The payment could not be confirmed yet. If PayPal took the money, the plan will still start when it confirms.');
    }
    return { received: true };
}

const digest = (value) => createHash('sha256').update(String(value)).digest();
const secretMatches = (given) => Boolean(config.billing.secret && given) && timingSafeEqual(digest(given), digest(config.billing.secret));

/** When bigger plan replaces a running one, the unused days carry over at their value. */
function termEnd(current, plan, period, now) {
    const left = current.plan !== 'free' && current.until ? Math.max(0, new Date(current.until) - now) : 0;
    const carried = current.plan === plan ? left : left * ((PAID[current.plan]?.monthCents ?? 0) / PAID[plan].monthCents);
    return new Date(now.getTime() + PERIODS[period].days * DAY + carried);
}

/**
 * The call back from the payment service after the provider confirmed the money.
 * A 4xx answer tells it not to try again; anything else is retried.
 */
async function fulfill({ metadata, amountMinor, currency, provider, providerRef }) {
    const orderId = metadata?.orderId;
    if (!UUID.test(String(orderId || ''))) throw badRequest('No order is named.');
    const outcome = await systemTransaction(async (db) => {
        const order = (await db.query(
            `SELECT id, workspace_id AS "workspaceId", plan, period, charge_minor::text AS "chargeMinor",
                    charge_currency AS "chargeCurrency", provider, status, created_by AS "createdBy"
             FROM billing_orders WHERE id = $1 FOR UPDATE`, [orderId],
        )).rows[0];
        if (!order) throw badRequest('That order does not exist.');
        // A late repeat of the confirmation must not bring back a refunded plan.
        if (['paid', 'refunding', 'refunded'].includes(order.status)) return { duplicate: true };
        const matches = String(amountMinor) !== 'undefined' && Number(amountMinor) === Number(order.chargeMinor)
            && String(currency || '').toUpperCase() === order.chargeCurrency
            && String(provider || '').toLowerCase() === order.provider;
        if (!matches) {
            await db.query("UPDATE billing_orders SET status = 'failed', note = $2 WHERE id = $1",
                [order.id, `confirmed ${amountMinor} ${currency} by ${provider}, expected ${order.chargeMinor} ${order.chargeCurrency} by ${order.provider}`.slice(0, 300)]);
            return { mismatch: true };
        }
        if (!paidPlan(order.plan)) throw badRequest('That plan does not exist.');
        const current = (await db.query('SELECT plan, plan_until AS "until" FROM workspaces WHERE id = $1 FOR UPDATE', [order.workspaceId])).rows[0];
        const until = termEnd(current, order.plan, order.period, new Date());
        const p = PAID[order.plan];
        await db.query(
            'UPDATE workspaces SET plan = $2, plan_until = $3, max_sites = $4, max_pages = $5, audits_daily = $6, leads_monthly = $7 WHERE id = $1',
            [order.workspaceId, order.plan, until, p.sites, p.pages, p.auditsPerDay, p.leadsPerMonth],
        );
        await db.query("UPDATE billing_orders SET status = 'paid', paid_at = now(), access_until = $2, provider_ref = COALESCE($3, provider_ref), note = NULL WHERE id = $1",
            [order.id, until, providerRef || null]);
        const member = (await db.query('SELECT email FROM members WHERE workspace_id = $1 AND user_id = $2', [order.workspaceId, order.createdBy])).rows[0];
        return { order: { ...order, providerRef }, email: member?.email, until };
    });
    if (outcome.mismatch) throw new AppError('AMOUNT_MISMATCH', 'The confirmed payment does not match the order.', 400);
    if (outcome.duplicate) return { applied: false, duplicate: true };
    // The plan is already granted; a reporting fault must not make the payment service retry.
    await spine.report(outcome.order, outcome.email).catch((err) => console.error('[seo] payment not reported to admin', String(outcome.order.id).replace(/[\r\n]/g, ' '), String(err.message).replace(/[\r\n]/g, ' ')));
    return { applied: true, until: outcome.until };
}

/** Plans that have run out return to the free limits. Nothing is deleted. */
async function expire() {
    const f = free();
    await pool.query(
        `UPDATE workspaces SET plan = 'free', plan_until = NULL, max_sites = $1, max_pages = $2, audits_daily = $3, leads_monthly = $4
         WHERE plan <> 'free' AND plan_until < now()`, [f.sites, f.pages, f.auditsPerDay, f.leadsPerMonth],
    );
}

module.exports = { providers, plans, overview, checkout, paypalReturn, fulfill, expire, secretMatches, termEnd };
