'use strict';
const db = require('../db/pool');
const wallet = require('./wallet');
const settings = require('./settings');
const grantMarkers = require('./grantMarkers');
const { badRequest, conflict } = require('../utils/errors');

async function redeemCoupon(userId, rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,40}$/.test(code)) throw badRequest('That code is not valid.');
    return db.tx(async (c) => {
        const { rows: [coupon] } = await c.query('SELECT * FROM coupons WHERE code = $1 FOR UPDATE', [code]);
        if (!coupon || !coupon.active || (coupon.expires_at && coupon.expires_at < new Date())) throw badRequest('That code is not valid or has expired.');
        if (coupon.max_redemptions !== null && coupon.redeemed_count >= coupon.max_redemptions) throw badRequest('That code has been fully redeemed.');
        if (await grantMarkers.claimed(c, userId, `coupon:${code}`)) throw conflict('You have already used this code.');
        const { rowCount } = await c.query('INSERT INTO coupon_redemptions (coupon_code, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [code, userId]);
        if (!rowCount) throw conflict('You have already used this code.');
        await c.query('UPDATE coupons SET redeemed_count = redeemed_count + 1 WHERE code = $1', [code]);
        const days = coupon.valid_days || await settings.get('promotional_credit_valid_days');
        const r = await wallet.grant(c, {
            userId, credits: coupon.credits, source: 'promotional', expiresAt: new Date(Date.now() + days * 86_400_000),
            originRef: `coupon:${code}`, reason: `Code ${code}`,
        });
        return { credits: coupon.credits, balance: r.balance, expiresInDays: days };
    });
}

async function notifications(userId) {
    const { rows } = await db.query('SELECT id, kind, title, body, link, read_at, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [userId]);
    const unread = rows.filter((r) => !r.read_at).length;
    return { unread, items: rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, link: r.link, readAt: r.read_at, createdAt: r.created_at })) };
}

async function markRead(userId, ids) {
    if (ids === 'all') await db.query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [userId]);
    else await db.query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND id = ANY($2) AND read_at IS NULL', [userId, ids]);
}

async function creditHistory(userId, { before } = {}) {
    const { rows } = await db.query(
        `SELECT id, entry_type, amount, balance_after, source, reason, created_at FROM credit_ledger
         WHERE user_id = $1 AND ($2::bigint IS NULL OR id < $2) ORDER BY id DESC LIMIT 51`,
        [userId, before || null],
    );
    const page = rows.slice(0, 50);
    return {
        items: page.map((r) => ({ id: r.id, type: r.entry_type, amount: r.amount, balanceAfter: r.balance_after, source: r.source, reason: r.reason, createdAt: r.created_at })),
        nextCursor: rows.length > 50 ? String(page[page.length - 1].id) : null,
    };
}

async function usage(userId, days = 30) {
    const { rows } = await db.query(
        `WITH d AS (SELECT generate_series(date_trunc('day', now()) - make_interval(days => $2 - 1), date_trunc('day', now()), interval '1 day') AS day)
         SELECT d.day, COUNT(j.id) FILTER (WHERE j.status = 'succeeded')::int AS generations, COALESCE(SUM(j.charged_credits), 0)::int AS credits
         FROM d LEFT JOIN generation_jobs j ON j.user_id = $1 AND date_trunc('day', j.created_at) = d.day
         GROUP BY d.day ORDER BY d.day`,
        [userId, days],
    );
    return rows.map((r) => ({ day: r.day, generations: r.generations, credits: r.credits }));
}

module.exports = {
    usage, redeemCoupon, notifications, markRead, creditHistory };
