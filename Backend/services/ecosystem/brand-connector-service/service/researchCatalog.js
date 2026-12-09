'use strict';
// The plan catalog: plans, their limits and their per-currency prices live in the database so staff can change them without a release.
// Nothing here knows a price. A plan with no price for a given interval and currency simply cannot be bought in it.
const db = require('../models');

const LIMIT_KEYS = ['saved', 'tracked', 'connect', 'aiCredits', 'freshPerHour', 'riskChecks', 'workspaces', 'seats', 'plannerItems', 'businessDeals'];
const INTERVALS = ['month', 'year'];
const CURRENCY = /^[A-Z]{3}$/;
const DAY = 86_400_000;
const TTL = 30_000;

/** Keeps only known limits, each a whole number >= 0. Returns { ok, limits | error }. Pure. */
const cleanLimits = (input) => {
    if (!input || typeof input !== 'object') return { ok: false, error: 'limits must be an object' };
    const out = {};
    for (const k of LIMIT_KEYS) {
        const v = input[k];
        if (!Number.isInteger(v) || v < 0 || v > 10_000_000) return { ok: false, error: `${k} must be a whole number from 0 to 10,000,000` };
        out[k] = v;
    }
    const extra = Object.keys(input).filter((k) => !LIMIT_KEYS.includes(k));
    return extra.length ? { ok: false, error: `unknown limit: ${extra[0]}` } : { ok: true, limits: out };
};

/** What one month costs, for comparing an annual price with a monthly one. Pure. */
const monthly = (amountMinor, interval) => (interval === 'year' ? amountMinor / 12 : amountMinor);

/** 'upgrade' | 'downgrade' | 'same' by plan rank. A change is judged on the plan, never on price, so a discount cannot turn it round. Pure. */
const changeKind = (fromRank, toRank) => (toRank > fromRank ? 'upgrade' : toRank < fromRank ? 'downgrade' : 'same');

/**
 * What a payment webhook means for a subscription. Pure, so it can be tested without Razorpay.
 * Returns { status, ... } or null when the event is not one we act on.
 */
const reading = (event) => {
    switch (event) {
        case 'subscription.activated':
        case 'subscription.charged':
        case 'subscription.resumed': return { status: 'active' };
        case 'subscription.pending': return { status: 'past_due' };   // a charge failed and Razorpay is retrying
        case 'subscription.halted':
        case 'subscription.cancelled':
        case 'subscription.completed':
        case 'subscription.expired': return { status: 'ended' };
        default: return null;
    }
};

/** How long a past-due account keeps its plan after the period ended. Returns the instant access stops. Pure. */
const accessUntil = ({ status, periodEnd, graceDays }) => {
    if (!periodEnd) return status === 'active' ? Infinity : 0;
    const end = new Date(periodEnd).getTime();
    return status === 'past_due' ? end + graceDays * DAY : status === 'active' ? end : 0;
};

let cache = null;
const invalidate = () => { cache = null; };

/** All plans (inactive too: people already on one keep it) as { id: {id,name,rank,active,highlights,...limits} }, plus the grace period. */
const load = async (now = Date.now()) => {
    if (cache && cache.at + TTL > now) return cache.data;
    const rows = await db.MediaResearchPlan.findAll({ order: [['rank', 'ASC']] });
    const grace = await db.MediaResearchSetting.findByPk('billing_grace_days');
    const plans = {};
    for (const r of rows) plans[r.id] = { id: r.id, name: r.name, rank: r.rank, active: r.active, highlights: r.highlights || [], ...r.limits };
    // The one plan staff mark as recommended on the pricing page, if any.
    const pick = await db.MediaResearchSetting.findByPk('recommended_plan');
    if (pick && plans[pick.value]) plans[pick.value].recommended = true;
    const data = { plans, graceDays: grace ? Number(grace.value) : 3 };
    cache = { at: now, data };
    return data;
};

const prices = (where = {}) => db.MediaResearchPlanPrice.findAll({ where, order: [['plan_id', 'ASC'], ['interval', 'ASC'], ['currency', 'ASC']] });

/** What a person can buy: active plans with active prices only. */
const offers = async () => {
    const { plans } = await load();
    const list = await prices({ active: true });
    return Object.values(plans).filter((p) => p.active).map((p) => ({
        id: p.id, name: p.name, rank: p.rank, highlights: p.highlights, recommended: Boolean(p.recommended),
        limits: Object.fromEntries(LIMIT_KEYS.map((k) => [k, p[k]])),
        prices: list.filter((x) => x.plan_id === p.id).map((x) => ({ id: x.id, interval: x.interval, currency: x.currency, amount_minor: x.amount_minor, buyable: Boolean(x.provider_plan_id) })),
    }));
};

module.exports = { LIMIT_KEYS, INTERVALS, CURRENCY, cleanLimits, monthly, changeKind, reading, accessUntil, load, invalidate, prices, offers };
