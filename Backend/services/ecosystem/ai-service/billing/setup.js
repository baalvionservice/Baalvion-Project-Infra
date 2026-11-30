'use strict';
// What is still missing before customers can pay, and the one step that creates something at
// Razorpay: a subscription plan matching ours. No secret is ever returned.
const db = require('../db/pool');
const config = require('../config/appConfig');
const razorpay = require('./razorpay');
const audit = require('../service/audit');
const { planMatches, PERIOD } = require('./service');
const { badRequest, notFound, unavailable } = require('../utils/errors');

// What to tick when adding the webhook in the Razorpay dashboard.
const EVENTS = [
    'payment.authorized', 'payment.captured', 'payment.failed', 'order.paid', 'refund.processed', 'payment.dispute.created', 'payment.dispute.lost',
    'subscription.authenticated', 'subscription.activated', 'subscription.charged', 'subscription.pending', 'subscription.halted',
    'subscription.cancelled', 'subscription.completed', 'subscription.paused', 'subscription.resumed',
];

const paidPlans = async () => (await db.query("SELECT * FROM plans WHERE active AND billing_interval <> 'none' ORDER BY sort_order")).rows;

const check = (key, label, state, detail) => ({ key, label, state, detail });

async function status() {
    const checks = [];
    const keyId = razorpay.keyId();
    const mode = keyId.startsWith('rzp_test_') ? 'test' : keyId.startsWith('rzp_live_') ? 'live' : null;

    let keysWork = false;
    if (!razorpay.isConfigured()) checks.push(check('keys', 'Razorpay keys', 'missing', 'Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET on the server, then restart.'));
    else {
        try {
            await razorpay.ping();
            keysWork = true;
            checks.push(check('keys', 'Razorpay keys', 'ok', mode ? `Accepted. These are ${mode} keys.` : 'Accepted.'));
        } catch (err) {
            checks.push(check('keys', 'Razorpay keys', 'problem', `Razorpay did not accept them: ${String(err.message).slice(0, 200)}`));
        }
    }
    checks.push(razorpay.webhooksConfigured()
        ? check('webhook_secret', 'Webhook secret', 'ok', 'Set. A real notification below proves it matches.')
        : check('webhook_secret', 'Webhook secret', 'missing', 'Set RAZORPAY_WEBHOOK_SECRET to the secret you type into the Razorpay webhook.'));

    for (const plan of await paidPlans()) {
        const label = `${plan.name} plan`;
        if (!plan.razorpay_plan_id) checks.push(check(`plan:${plan.code}`, label, 'missing', 'Not connected. Create it in Razorpay from Plans & pricing.'));
        else if (!keysWork) checks.push(check(`plan:${plan.code}`, label, 'missing', 'Connected, but it cannot be checked until the keys work.'));
        else {
            try {
                const ok = planMatches(plan, await razorpay.fetchPlan(plan.razorpay_plan_id));
                checks.push(check(`plan:${plan.code}`, label, ok ? 'ok' : 'problem', ok ? 'Price and period match.' : 'Razorpay would charge a different amount or period than we show.'));
            } catch (err) {
                checks.push(check(`plan:${plan.code}`, label, 'problem', `Razorpay cannot find it: ${String(err.message).slice(0, 200)}`));
            }
        }
    }
    checks.push(process.env.SELLER_GSTIN
        ? check('gstin', 'GSTIN', 'ok', 'Set: customers get tax invoices.')
        : check('gstin', 'GSTIN', 'optional', 'Not set: customers get plain receipts, not tax invoices.'));

    const { rows: [seen] } = await db.query("SELECT MAX(received_at) AS at, COUNT(*) FILTER (WHERE error IS NOT NULL AND processed_at IS NULL)::int AS failed FROM webhook_events WHERE provider = 'razorpay'");
    return {
        mode,
        checks,
        webhook: { url: `${config.publicUrl}/v1/webhooks/razorpay`, events: EVENTS, lastReceivedAt: seen.at, unprocessed: seen.failed },
        reminder: 'In the Razorpay dashboard, keep automatic capture on and ask for Subscriptions to be enabled.',
    };
}

async function connectPlan(actorId, code) {
    if (!razorpay.isConfigured()) throw unavailable('Set the Razorpay keys first.', 'PAYMENTS_NOT_CONFIGURED');
    const { rows: [plan] } = await db.query('SELECT * FROM plans WHERE code = $1', [code]);
    if (!plan) throw notFound('Unknown plan.');
    if (!PERIOD[plan.billing_interval] || Number(plan.price_minor) <= 0) throw badRequest('Only a paid monthly or yearly plan can be connected.');
    if (plan.razorpay_plan_id) {
        const remote = await razorpay.fetchPlan(plan.razorpay_plan_id).catch(() => null);
        if (planMatches(plan, remote)) return { razorpayPlanId: plan.razorpay_plan_id, created: false };
    }
    const made = await razorpay.createPlan({
        period: PERIOD[plan.billing_interval], name: `Baalvion AI ${plan.name}`,
        amountMinor: Number(plan.price_minor), currency: plan.currency.trim(), notes: { plan: plan.code },
    });
    await db.query('UPDATE plans SET razorpay_plan_id = $2, updated_at = now() WHERE code = $1', [code, made.id]);
    await audit.log(db, { actorId, action: 'plan.connect', targetType: 'plan', targetId: code, details: { razorpayPlanId: made.id, priceMinor: Number(plan.price_minor) } });
    return { razorpayPlanId: made.id, created: true };
}

module.exports = { status, connectPlan, EVENTS };
