'use strict';
// What each research plan allows. The Free plan's numbers can be changed by settings; paid plans are fixed here and are what a subscription unlocks.
const db = require('../models');

const num = (v, d) => Number(v) || d;
const free = () => ({
    id: 'free', name: 'Free', saved: num(process.env.RESEARCH_SAVED_LIMIT, 50), tracked: num(process.env.RESEARCH_TRACK_LIMIT, 5),
    connect: num(process.env.RESEARCH_CONNECT_LIMIT, 1), aiCredits: num(process.env.RESEARCH_AI_MONTHLY_CREDITS, 0), freshPerHour: 20, riskChecks: num(process.env.RESEARCH_RISK_MONTHLY_CHECKS, 10),
    workspaces: 1, seats: 1, plannerItems: num(process.env.RESEARCH_PLANNER_ITEMS, 100), businessDeals: num(process.env.RESEARCH_BUSINESS_DEALS, 10), projects: 2, reports: 3, rankTracks: num(process.env.RESEARCH_RANK_LIMIT, 3),
});
const PAID = {
    creator: { id: 'creator', name: 'Creator', saved: 200, tracked: 20, connect: 3, aiCredits: 500, freshPerHour: 60, riskChecks: 100, workspaces: 3, seats: 3, plannerItems: 2000, businessDeals: 200, projects: 10, reports: 25, rankTracks: 20 },
    agency: { id: 'agency', name: 'Agency', saved: 1000, tracked: 100, connect: 10, aiCredits: 3000, freshPerHour: 200, riskChecks: 500, workspaces: 10, seats: 15, plannerItems: 20000, businessDeals: 2000, projects: 50, reports: 100, rankTracks: 100 },
};
const PLAN_IDS = ['free', ...Object.keys(PAID)];

/** The paid plans now: from the database catalog, or the built-in starting set if the catalog table is empty or unreachable. */
const catalog = async () => {
    try { const c = await require('./researchCatalog').load(); if (Object.keys(c.plans).length) return c; } catch { /* fall back */ }
    return { plans: PAID, graceDays: 3 };
};
const planIds = async () => ['free', ...Object.keys((await catalog()).plans)];

/**
 * The plan in force for a user: a paid plan while its subscription is active and inside its period, or briefly past due after a failed
 * renewal (the grace days). Plans staff have retired still apply to people already on them.
 */
const planFor = async (userId, now = Date.now()) => {
    const row = await db.MediaResearchSubscription.findByPk(String(userId));
    const { plans, graceDays } = await catalog();
    const until = row ? require('./researchCatalog').accessUntil({ status: row.status, periodEnd: row.current_period_end, graceDays }) : 0;
    if (row && plans[row.plan] && until > now) return { ...plans[row.plan], period_end: row.current_period_end, via: null, past_due: row.status === 'past_due' };
    // Free days (trial, referral, coupon, ledger in researchGrowth) give the Creator plan's limits until they run out.
    const grant = await require('./researchGrowth').activeGrant(userId, now);
    // Free days keep the Creator plan's limits, but never its paid AI allowance: that stays with paying members. AI during free days is the
    // Free plan's own allowance (none unless RESEARCH_AI_MONTHLY_CREDITS gives one); RESEARCH_TRIAL_AI_CREDITS can set a number, never above the Creator plan's.
    if (grant) { const c = plans.creator || PAID.creator; return { ...c, aiCredits: Math.min(c.aiCredits, num(process.env.RESEARCH_TRIAL_AI_CREDITS, free().aiCredits)), period_end: grant.ends_at, via: grant.source }; }
    return { ...free(), period_end: null, via: null };
};

module.exports = { planFor, PLAN_IDS, PAID, free, catalog, planIds };
