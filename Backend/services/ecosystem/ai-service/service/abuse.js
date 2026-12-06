'use strict';
// Abuse controls for the free plan and beyond. Four jobs:
//   1. generation limits per person per day and month, checked inside the same transaction that
//      reserves credits, so simultaneous requests cannot slip past them;
//   2. a log of abuse events (limit hits, throttling, suspended sign-ins, signup clusters);
//   3. signup clustering: many new accounts from one network address are flagged for staff and,
//      only once staff have confirmed the address is the visitor's own, their free credits held;
//   4. the staff side: events, flags, per-person usage.
// Privacy: addresses are never stored, only a keyed one-way hash, kept for 30 days.
const net = require('node:net');
const db = require('../db/pool');
const settings = require('./settings');
const audit = require('./audit');
const { fingerprint } = require('../utils/secrets');
const { AppError, notFound, badRequest } = require('../utils/errors');

const hashIp = (ip) => fingerprint(`ip:${ip}`);

// Behind our own proxies the visitor's address is the first entry of X-Forwarded-For (the front
// proxy replaces whatever a visitor sends). CLIENT_IP_SOURCE=first_forwarded turns that on;
// the default is what Express saw.
function clientIp(req) {
    // Behind Cloudflare, CF-Connecting-IP is set by Cloudflare itself (a visitor-supplied
    // X-Forwarded-For can be forged at its left end). CLIENT_IP_SOURCE=cf_connecting_ip uses it.
    if (process.env.CLIENT_IP_SOURCE === 'cf_connecting_ip') {
        const cf = String(req.headers['cf-connecting-ip'] || '').trim();
        if (net.isIP(cf)) return cf;
    }
    if (process.env.CLIENT_IP_SOURCE === 'first_forwarded') {
        const first = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
        if (net.isIP(first)) return first;
    }
    return req.ip || null;
}

async function record(kind, { userId = null, severity = 'info', detail = {} } = {}) {
    try {
        await db.query('INSERT INTO abuse_events (user_id, kind, severity, detail) VALUES ($1, $2, $3, $4)', [userId, kind, severity, JSON.stringify(detail)]);
    } catch (err) {
        console.error('[ai] abuse event not recorded', err.message);
    }
}

// The same thing happening over and over is one event per gap, not thousands of rows.
const lastSeen = new Map();
async function recordOnce(key, gapMs, kind, options) {
    const now = Date.now();
    if (now - (lastSeen.get(key) || 0) < gapMs) return;
    if (lastSeen.size > 5000) for (const [k, t] of lastSeen) if (now - t > gapMs) lastSeen.delete(k);
    lastSeen.set(key, now);
    await record(kind, options);
}

// ---- generation limits ----------------------------------------------------------------------

// Take before the wallet lock, so every request by one person queues here first.
async function lockActor(c, userId) {
    await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`gen:${userId}`]);
}

async function planClass(q, userId) {
    const { rows } = await q.query(
        `SELECT 1 FROM subscriptions WHERE user_id = $1 AND status IN ('active', 'authenticated', 'pending')
         UNION ALL
         SELECT 1 FROM credit_buckets WHERE user_id = $1 AND source = 'purchase' AND remaining > 0 AND (expires_at IS NULL OR expires_at > now())
         LIMIT 1`,
        [userId],
    );
    return rows.length ? 'paid' : 'free';
}

const DAY_START = "(date_trunc('day', timezone('utc', now())) AT TIME ZONE 'UTC')";
const MONTH_START = "(date_trunc('month', timezone('utc', now())) AT TIME ZONE 'UTC')";

async function counts(q, userId) {
    const { rows: [r] } = await q.query(
        `SELECT COUNT(*) FILTER (WHERE created_at >= ${DAY_START})::int AS today, COUNT(*)::int AS month
           FROM generation_jobs
          WHERE user_id = $1 AND channel <> 'staff_test' AND status NOT IN ('failed', 'canceled') AND created_at >= ${MONTH_START}`,
        [userId],
    );
    return r;
}

async function assertWithinGenerationLimits(c, userId) {
    const [limits, cls] = await Promise.all([settings.get('generation_limits'), planClass(c, userId)]);
    const cap = limits?.[cls] || {};
    if (!cap.daily && !cap.monthly) return;
    const n = await counts(c, userId);
    if (cap.daily && n.today >= cap.daily) {
        throw Object.assign(new AppError('DAILY_LIMIT_REACHED', `You have reached today's limit of ${cap.daily} generations. It resets at midnight UTC.`, 429),
            { abuse: { kind: 'limit_daily', detail: { limit: cap.daily, used: n.today, plan: cls } } });
    }
    if (cap.monthly && n.month >= cap.monthly) {
        throw Object.assign(new AppError('MONTHLY_LIMIT_REACHED', `You have reached this month's limit of ${cap.monthly} generations. It resets on the 1st (UTC).`, 429),
            { abuse: { kind: 'limit_monthly', detail: { limit: cap.monthly, used: n.month, plan: cls } } });
    }
}

// ---- signup clustering ----------------------------------------------------------------------

async function ensureFlag(userId, kind, reason) {
    await db.query("INSERT INTO abuse_flags (user_id, kind, reason) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [userId, kind, reason]);
}

async function noteSignup(userId, ip) {
    if (!ip) return;
    const h = hashIp(ip);
    await db.query('INSERT INTO signup_signals (user_id, ip_hash) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, h]);
    const s = await settings.all();
    const { rows: [c] } = await db.query(
        `SELECT COUNT(*) FILTER (WHERE ip_hash = $1 AND created_at > now() - interval '24 hours')::int AS same_day,
                COUNT(*) FILTER (WHERE ip_hash = $1)::int AS same_week,
                COUNT(*)::int AS all_week,
                COUNT(DISTINCT ip_hash)::int AS addresses_week
           FROM signup_signals WHERE created_at > now() - interval '7 days'`,
        [h],
    );
    // If a busy week's signups come from one or two addresses in all, those are proxies in front
    // of us, not people: say so once a day and flag nobody. One address among many others is not
    // that: it is what a farm of accounts looks like.
    if (c.all_week >= 10 && c.addresses_week <= 2) {
        return recordOnce('ip_unreliable', 86_400_000, 'ip_unreliable', { severity: 'warn', detail: { note: 'Most new accounts share one address; signup clustering is paused.' } });
    }
    if (c.same_day >= s.abuse_signup_flag_per_ip_day) {
        await ensureFlag(userId, 'review', `${c.same_day} new accounts from one network address in 24 hours.`);
        await record('signup_cluster', { userId, severity: 'warn', detail: { accountsFromSameAddress: c.same_day } });
    }
    if (c.same_day >= s.abuse_signup_hold_per_ip_day) {
        if (s.abuse_ip_trusted === true) {
            await ensureFlag(userId, 'free_grant_hold', `${c.same_day} new accounts from one network address in 24 hours; free credits held until staff review.`);
            await record('free_grant_held', { userId, severity: 'block', detail: { accountsFromSameAddress: c.same_day } });
        } else {
            await record('free_grant_hold_skipped', { userId, severity: 'info', detail: { reason: 'address_not_confirmed_as_visitor' } });
        }
    }
}

async function freeGrantHeld(q, userId) {
    const { rows } = await q.query("SELECT 1 FROM abuse_flags WHERE user_id = $1 AND kind = 'free_grant_hold' AND status = 'open'", [userId]);
    return rows.length > 0;
}

// ---- staff ----------------------------------------------------------------------------------

async function events({ kind, userId, severity, offset = 0 } = {}) {
    const where = [];
    const args = [];
    if (kind) { args.push(kind); where.push(`e.kind = $${args.length}`); }
    if (userId) { args.push(userId); where.push(`e.user_id = $${args.length}`); }
    if (severity) { args.push(severity); where.push(`e.severity = $${args.length}`); }
    args.push(offset);
    const { rows } = await db.query(
        `SELECT e.id, e.user_id, e.kind, e.severity, e.detail, e.created_at FROM abuse_events e
          ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY e.created_at DESC LIMIT 100 OFFSET $${args.length}`,
        args,
    );
    return rows.map((r) => ({ id: r.id, userId: r.user_id, kind: r.kind, severity: r.severity, detail: r.detail, at: r.created_at }));
}

async function summary(days = 7) {
    const [{ rows: byKind }, { rows: top }, { rows: [open] }] = await Promise.all([
        db.query("SELECT kind, severity, COUNT(*)::int AS n FROM abuse_events WHERE created_at > now() - make_interval(days => $1) GROUP BY 1, 2 ORDER BY n DESC", [days]),
        db.query("SELECT user_id, COUNT(*)::int AS n FROM abuse_events WHERE user_id IS NOT NULL AND created_at > now() - make_interval(days => $1) GROUP BY 1 ORDER BY n DESC LIMIT 10", [days]),
        db.query("SELECT COUNT(*)::int AS n FROM abuse_flags WHERE status = 'open'"),
    ]);
    return { days, openFlags: open.n, byKind, topUsers: top.map((r) => ({ userId: r.user_id, events: r.n })) };
}

async function flags(status = 'open') {
    const { rows } = await db.query(
        `SELECT f.id, f.user_id, f.kind, f.status, f.reason, f.created_at, f.resolved_at, f.resolution, u.status AS user_status
           FROM abuse_flags f JOIN users u ON u.id = f.user_id WHERE f.status = $1 ORDER BY f.created_at DESC LIMIT 200`,
        [status],
    );
    return rows.map((r) => ({ id: r.id, userId: r.user_id, kind: r.kind, status: r.status, reason: r.reason, at: r.created_at, resolvedAt: r.resolved_at, resolution: r.resolution, userStatus: r.user_status }));
}

async function resolveFlag(actorId, id, action, reason) {
    const status = { release: 'released', dismiss: 'dismissed', suspend: 'suspended' }[action];
    if (!status) throw badRequest('Unknown action.');
    const { rows: [flag] } = await db.query("SELECT * FROM abuse_flags WHERE id = $1 AND status = 'open'", [id]);
    if (!flag) throw notFound('That flag is not open.');
    if (action === 'suspend') await require('./admin').setUserStatus(actorId, flag.user_id, 'SUSPENDED', reason);
    await db.tx(async (c) => {
        await c.query("UPDATE abuse_flags SET status = $2, resolved_at = now(), resolved_by = $3, resolution = $4 WHERE id = $1", [id, status, actorId, reason]);
        await audit.log(c, { actorId, action: `abuse.flag.${action}`, targetType: 'user', targetId: flag.user_id, details: { flag: id, kind: flag.kind, reason } });
    });
    return { id, status };
}

async function userUsage(userId) {
    const [limits, cls, n, ev, fl] = await Promise.all([
        settings.get('generation_limits'), planClass(db, userId), counts(db, userId),
        events({ userId }), db.query("SELECT id, kind, status, reason, created_at FROM abuse_flags WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20", [userId]),
    ]);
    return { plan: cls, limits: limits?.[cls] || null, usedToday: n.today, usedThisMonth: n.month, recentEvents: ev.slice(0, 20), flags: fl.rows };
}

module.exports = {
    hashIp, clientIp, record, recordOnce, lockActor, assertWithinGenerationLimits, noteSignup, freeGrantHeld,
    events, summary, flags, resolveFlag, userUsage,
};
