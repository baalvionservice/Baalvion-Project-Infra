'use strict';
const db = require('../db/pool');
const config = require('../config/appConfig');
const wallet = require('./wallet');
const audit = require('./audit');

async function provision(subject) {
    const { rows } = await db.query(
        `INSERT INTO users (platform_subject) VALUES ($1)
         ON CONFLICT (platform_subject) DO UPDATE SET platform_subject = EXCLUDED.platform_subject
         RETURNING id, status, display_name, created_at, (xmax = 0) AS created`,
        [subject],
    );
    const user = rows[0];
    if (user.created && config.bootstrapAdminSubject && subject === config.bootstrapAdminSubject) {
        await db.query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'admin') ON CONFLICT DO NOTHING", [user.id]);
        await audit.log(db, { actorId: user.id, action: 'role.bootstrap', targetType: 'user', targetId: user.id, details: { role: 'admin' } });
    }
    return user;
}

async function rolesFor(userId) {
    const { rows } = await db.query('SELECT role FROM user_roles WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
    return rows.map((r) => r.role);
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
    return db.tx(async (c) => {
        if (await activeSubscription(c, userId)) return { granted: false, reason: 'subscribed' };
        const { rows: [plan] } = await c.query("SELECT monthly_credits FROM plans WHERE code = 'free' AND active");
        if (!plan || plan.monthly_credits <= 0) return { granted: false, reason: 'no_free_plan' };
        const r = await wallet.grant(c, {
            userId, credits: plan.monthly_credits, source: 'subscription', expiresAt: monthEnd(),
            originRef: `free:${monthKey()}`, reason: 'Free plan monthly credits',
        });
        return { granted: !r.duplicate };
    });
}

module.exports = { provision, rolesFor, activeSubscription, ensureFreeGrant };
