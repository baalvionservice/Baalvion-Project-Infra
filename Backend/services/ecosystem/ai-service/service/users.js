'use strict';
const db = require('../db/pool');
const wallet = require('./wallet');
const grantMarkers = require('./grantMarkers');
const settings = require('./settings');
const abuse = require('./abuse');
const { AppError } = require('../utils/errors');

const COLUMNS = 'id, status, display_name, created_at';
const find = async (subject) => (await db.query(`SELECT ${COLUMNS} FROM users WHERE platform_subject = $1`, [subject])).rows[0] || null;

// Runs on every signed-in request, so the common case is a read: writing each time would leave a
// dead row version behind per request.
async function provision(subject, ctx = {}) {
    const existing = await find(subject);
    if (existing) return existing;
    if (!(await settings.get('signup_open'))) throw new AppError('SIGNUP_CLOSED', 'Baalvion AI is not accepting new accounts at the moment.', 403);
    const { rows } = await db.query(
        `INSERT INTO users (platform_subject) VALUES ($1) ON CONFLICT (platform_subject) DO NOTHING RETURNING ${COLUMNS}`,
        [subject],
    );
    if (!rows[0]) return find(subject);
    // A new account: note where it came from (a keyed hash, never the address). Never blocks sign-in.
    await abuse.noteSignup(rows[0].id, ctx.ip).catch((err) => console.error('[ai] signup signal failed', err.message));
    return rows[0];
}

async function activeSubscription(q, userId) {
    const { rows } = await q.query(
        `SELECT s.*, p.name AS plan_name, p.monthly_credits FROM subscriptions s JOIN plans p ON p.code = s.plan_code
         WHERE s.user_id = $1 AND s.status IN ('active', 'authenticated', 'pending') ORDER BY s.created_at DESC LIMIT 1`,
        [userId],
    );
    return rows[0] || null;
}

const monthKey = (d = new Date()) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
const monthEnd = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));

// Free-plan credits, once per calendar month (UTC), expiring at month end so they never pile
// up. Only for verified email addresses: an unverified account costs us nothing to create.
async function ensureFreeGrant(userId, emailVerified) {
    if (emailVerified !== true) return { granted: false, reason: 'email_unverified' };
    // Asked on every page load: skip the transaction and wallet lock once this month's is done.
    const { rows: already } = await db.query('SELECT 1 FROM credit_buckets WHERE user_id = $1 AND origin_ref = $2', [userId, `free:${monthKey()}`]);
    if (already.length) return { granted: false, reason: 'already_granted' };
    if (await abuse.freeGrantHeld(db, userId)) return { granted: false, reason: 'held_for_review' };
    return db.tx(async (c) => {
        if (await activeSubscription(c, userId)) return { granted: false, reason: 'subscribed' };
        const { rows: [plan] } = await c.query("SELECT monthly_credits FROM plans WHERE code = 'free' AND active");
        if (!plan || plan.monthly_credits <= 0) return { granted: false, reason: 'no_free_plan' };
        const originRef = `free:${monthKey()}`;
        if (await grantMarkers.claimed(c, userId, originRef)) return { granted: false, reason: 'already_claimed' };
        const r = await wallet.grant(c, {
            userId, credits: plan.monthly_credits, source: 'subscription', expiresAt: monthEnd(),
            originRef, reason: 'Free plan monthly credits',
        });
        return { granted: !r.duplicate };
    });
}

module.exports = { provision, activeSubscription, ensureFreeGrant };
