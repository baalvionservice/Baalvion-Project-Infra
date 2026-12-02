'use strict';
// What each research plan allows. The Free plan's numbers can be changed by settings; paid plans are fixed here and are what a subscription unlocks.
const db = require('../models');

const num = (v, d) => Number(v) || d;
const free = () => ({
    id: 'free', name: 'Free', saved: num(process.env.RESEARCH_SAVED_LIMIT, 50), tracked: num(process.env.RESEARCH_TRACK_LIMIT, 5),
    connect: num(process.env.RESEARCH_CONNECT_LIMIT, 1), aiCredits: num(process.env.RESEARCH_AI_MONTHLY_CREDITS, 50), freshPerHour: 20,
});
const PAID = {
    creator: { id: 'creator', name: 'Creator', saved: 200, tracked: 20, connect: 3, aiCredits: 500, freshPerHour: 60 },
    agency: { id: 'agency', name: 'Agency', saved: 1000, tracked: 100, connect: 10, aiCredits: 3000, freshPerHour: 200 },
};
const PLAN_IDS = ['free', ...Object.keys(PAID)];

/** The plan in force for a user: a paid plan only while its subscription is active and not past its period end. */
const planFor = async (userId, now = Date.now()) => {
    const row = await db.MediaResearchSubscription.findByPk(String(userId));
    const live = row && row.status === 'active' && PAID[row.plan] && (!row.current_period_end || new Date(row.current_period_end).getTime() > now);
    return live ? { ...PAID[row.plan], period_end: row.current_period_end } : { ...free(), period_end: null };
};

module.exports = { planFor, PLAN_IDS, PAID, free };
