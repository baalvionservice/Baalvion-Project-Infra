'use strict';
// Staff reporting and support tools. Money is shown in the currency it happened in: revenue in
// INR, provider cost in USD, and a difference only when finance has entered an exchange rate.
const db = require('../db/pool');
const settings = require('./settings');
const storage = require('./storage');
const audit = require('./audit');
const moderation = require('./moderation');
const { notFound, conflict } = require('../utils/errors');

const COST = 'COALESCE(j.provider_billed_usd_micros, j.actual_cost_usd_micros)';
const since = (column) => `${column} > now() - make_interval(days => $1)`;

// Every credit that moved is in the ledger, so for each person the ledger total must equal what
// is left in their buckets. A difference means money has gone wrong somewhere.
async function reconciliation(limit = 20) {
    const { rows } = await db.query(
        `WITH l AS (SELECT user_id, SUM(amount)::bigint AS total FROM credit_ledger GROUP BY user_id),
              b AS (SELECT user_id, SUM(remaining)::bigint AS total FROM credit_buckets GROUP BY user_id)
         SELECT COALESCE(l.user_id, b.user_id) AS user_id, COALESCE(l.total, 0)::bigint AS ledger, COALESCE(b.total, 0)::bigint AS buckets
         FROM l FULL JOIN b ON b.user_id = l.user_id
         WHERE COALESCE(l.total, 0) <> COALESCE(b.total, 0) LIMIT $1`,
        [limit],
    );
    return { balanced: rows.length === 0, mismatches: rows.map((r) => ({ userId: r.user_id, ledger: r.ledger, buckets: r.buckets })) };
}

async function wallets(days = 30) {
    const [{ rows: outstanding }, { rows: [held] }, { rows: movement }, { rows: top }, check] = await Promise.all([
        db.query('SELECT source, SUM(remaining)::bigint AS credits, COUNT(DISTINCT user_id)::int AS holders FROM credit_buckets WHERE remaining > 0 AND (expires_at IS NULL OR expires_at > now()) GROUP BY source ORDER BY credits DESC'),
        db.query("SELECT COALESCE(SUM(amount), 0)::bigint AS credits, COUNT(*)::int AS n FROM credit_reservations WHERE status = 'held'"),
        db.query(`SELECT entry_type, SUM(amount)::bigint AS credits, COUNT(*)::int AS entries FROM credit_ledger WHERE ${since('created_at')} GROUP BY entry_type ORDER BY entry_type`, [days]),
        db.query(`SELECT user_id, SUM(remaining)::bigint AS credits FROM credit_buckets WHERE remaining > 0 AND (expires_at IS NULL OR expires_at > now()) GROUP BY user_id ORDER BY credits DESC LIMIT 10`),
        reconciliation(),
    ]);
    return {
        days,
        outstanding: outstanding.map((r) => ({ source: r.source, credits: r.credits, holders: r.holders })),
        held: { credits: held.credits, reservations: held.n },
        movement: movement.map((r) => ({ type: r.entry_type, credits: r.credits, entries: r.entries })),
        largestBalances: top.map((r) => ({ userId: r.user_id, credits: r.credits })),
        reconciliation: check,
    };
}

const contribution = (revenueMinor, costUsdMicros, rate) => (rate ? Number(revenueMinor) - Math.round((Number(costUsdMicros) / 1e6) * rate * 100) : null);

// A team's generations are paid by its owner, so cost is attributed to whoever's credits paid.
async function customers(days = 30, limit = 100) {
    const rate = await settings.get('usd_inr_rate');
    const { rows } = await db.query(
        `WITH revenue AS (
             SELECT user_id, SUM(amount_minor - refunded_minor)::bigint AS minor FROM payments
             WHERE status IN ('captured','partially_refunded','refunded') AND currency = 'INR' AND ${since('created_at')} GROUP BY user_id),
         usage AS (
             SELECT COALESCE(r.user_id, j.user_id) AS user_id, COUNT(*)::int AS jobs, COALESCE(SUM(j.charged_credits), 0)::bigint AS credits,
                    COALESCE(SUM(${COST}), 0)::bigint AS cost
             FROM generation_jobs j LEFT JOIN credit_reservations r ON r.id = j.reservation_id
             WHERE ${since('j.created_at')} AND j.channel <> 'staff_test' GROUP BY 1)
         SELECT COALESCE(u.user_id, r.user_id) AS user_id, COALESCE(r.minor, 0)::bigint AS revenue, COALESCE(u.jobs, 0) AS jobs,
                COALESCE(u.credits, 0)::bigint AS credits, COALESCE(u.cost, 0)::bigint AS cost
         FROM usage u FULL JOIN revenue r ON r.user_id = u.user_id ORDER BY revenue DESC, cost DESC LIMIT $2`,
        [days, limit],
    );
    return {
        days,
        usdInrRate: rate,
        customers: rows.map((r) => ({ userId: r.user_id, revenueInrMinor: r.revenue, jobs: r.jobs, credits: r.credits, costUsdMicros: r.cost, contributionInrMinor: contribution(r.revenue, r.cost, rate) })),
    };
}

// Where the work came from. Credits are sold once and spent across products, so revenue is not
// split between them.
async function products(days = 30) {
    const { rows } = await db.query(
        `SELECT CASE WHEN j.channel = 'staff_test' THEN 'staff_tests'
                     WHEN j.routing->>'source' = 'workflow' THEN 'workflows'
                     WHEN j.channel = 'api' THEN 'developer_api'
                     WHEN j.requested_model = 'auto' THEN 'smart_select'
                     ELSE 'studio' END AS product,
                COUNT(*)::int AS jobs, COUNT(*) FILTER (WHERE j.status = 'succeeded')::int AS succeeded,
                COUNT(*) FILTER (WHERE j.workspace_id IS NOT NULL)::int AS team_jobs,
                COALESCE(SUM(j.charged_credits), 0)::bigint AS credits, COALESCE(SUM(${COST}), 0)::bigint AS cost
         FROM generation_jobs j WHERE ${since('j.created_at')} GROUP BY 1 ORDER BY jobs DESC`,
        [days],
    );
    const { rows: [counts] } = await db.query(
        `SELECT (SELECT COUNT(*) FROM posts WHERE ${since('created_at')})::int AS posts,
                (SELECT COUNT(*) FROM workflow_runs WHERE ${since('created_at')})::int AS workflow_runs,
                (SELECT COUNT(*) FROM uploads WHERE ${since('created_at')})::int AS uploads,
                (SELECT COUNT(*) FROM brands WHERE deleted_at IS NULL)::int AS brands`,
        [days],
    );
    return {
        days,
        generation: rows.map((r) => ({ product: r.product, jobs: r.jobs, succeeded: r.succeeded, teamJobs: r.team_jobs, credits: r.credits, costUsdMicros: r.cost })),
        activity: { posts: counts.posts, workflowRuns: counts.workflow_runs, uploads: counts.uploads, brands: counts.brands },
    };
}

async function teams(limit = 100) {
    const { rows } = await db.query(
        `SELECT o.id, o.name, o.owner_id, o.monthly_credit_cap, o.created_at,
                (SELECT COUNT(*) FROM organization_members m WHERE m.organization_id = o.id)::int AS members,
                (SELECT COALESCE(SUM(charged_credits), 0) FROM generation_jobs j WHERE j.workspace_id = o.id AND j.created_at > now() - interval '30 days')::bigint AS credits_30d
         FROM organizations o WHERE o.kind = 'team' AND o.deleted_at IS NULL ORDER BY credits_30d DESC, o.created_at DESC LIMIT $1`,
        [limit],
    );
    return rows.map((r) => ({ id: r.id, name: r.name, ownerId: r.owner_id, members: r.members, monthlyCreditCap: r.monthly_credit_cap, credits30d: r.credits_30d, createdAt: r.created_at }));
}

// Run state only: staff do not need a customer's inputs to see that something is stuck.
async function workflowRuns({ status = null, limit = 100 } = {}) {
    const { rows } = await db.query(
        `SELECT r.id, r.name, r.status, r.started_by, r.organization_id, r.current_step, r.created_at, r.updated_at, r.finished_at,
                s.name AS step_name, s.error_code
         FROM workflow_runs r LEFT JOIN workflow_run_steps s ON s.run_id = r.id AND s.position = r.current_step
         WHERE ($1::text IS NULL OR r.status = $1) ORDER BY r.created_at DESC LIMIT $2`,
        [status, limit],
    );
    return rows.map((r) => ({
        id: r.id, name: r.name, status: r.status, userId: r.started_by, workspaceId: r.organization_id, step: r.step_name, errorCode: r.error_code,
        createdAt: r.created_at, updatedAt: r.updated_at, finishedAt: r.finished_at,
    }));
}

async function cancelRun(actorId, runId, reason) {
    const { rowCount } = await db.query("UPDATE workflow_runs SET status = 'canceled', finished_at = now(), updated_at = now() WHERE id = $1 AND status IN ('running', 'waiting_approval')", [runId]);
    if (!rowCount) throw conflict('That run is not active.');
    await audit.log(db, { actorId, action: 'workflow_run.staff_cancel', targetType: 'workflow_run', targetId: runId, details: { reason } });
}

// What support needs to answer "what happened to my account", without prompts or file contents.
async function timeline(userId) {
    const { rows: [u] } = await db.query('SELECT id, status, created_at FROM users WHERE id = $1', [userId]);
    if (!u) throw notFound('User not found.');
    const { rows: events } = await db.query(
        `SELECT * FROM (
            SELECT created_at AS at, 'generation' AS kind, model_id || ' ' || status || COALESCE(' (' || error_code || ')', '') AS summary, id::text AS ref FROM generation_jobs WHERE user_id = $1
            UNION ALL SELECT created_at, 'payment', purpose || ' ' || status || ' ' || currency || ' ' || (amount_minor / 100.0)::numeric(14,2), id::text FROM payments WHERE user_id = $1
            UNION ALL SELECT created_at, 'credits', entry_type || ' ' || amount || ': ' || reason, id::text FROM credit_ledger WHERE user_id = $1
            UNION ALL SELECT created_at, 'upload', kind || ' ' || source || CASE WHEN deleted_at IS NOT NULL THEN ' (deleted)' ELSE '' END, id::text FROM uploads WHERE user_id = $1
            UNION ALL SELECT created_at, 'workflow run', status, id::text FROM workflow_runs WHERE started_by = $1
            UNION ALL SELECT created_at, 'activity', action, COALESCE(target_id, '') FROM audit_logs WHERE actor_user_id = $1
         ) e ORDER BY at DESC LIMIT 200`,
        [userId],
    );
    const { rows: memberships } = await db.query(
        'SELECT o.id, o.name, o.kind, m.role FROM organization_members m JOIN organizations o ON o.id = m.organization_id WHERE m.user_id = $1 AND o.deleted_at IS NULL',
        [userId],
    );
    return { user: { id: u.id, status: u.status, createdAt: u.created_at }, workspaces: memberships, events };
}

async function notes(userId) {
    const { rows } = await db.query('SELECT id, author_id, body, created_at FROM support_notes WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100', [userId]);
    return rows.map((r) => ({ id: r.id, authorId: r.author_id, body: r.body, at: r.created_at }));
}

async function addNote(actorId, userId, body) {
    const { rows } = await db.query('SELECT 1 FROM users WHERE id = $1 AND erased_at IS NULL', [userId]);
    if (!rows.length) throw notFound('User not found.');
    await db.query('INSERT INTO support_notes (user_id, author_id, body) VALUES ($1, $2, $3)', [userId, actorId, body]);
    await audit.log(db, { actorId, action: 'support.note', targetType: 'user', targetId: userId });
    return notes(userId);
}

async function contentReports() {
    const rows = await moderation.openReports();
    return Promise.all(rows.map(async (r) => ({
        id: r.id, targetType: r.target_type, targetId: r.target_id, reason: r.reason, reporterId: r.reporter_id, createdAt: r.created_at,
        contentType: r.content_type, url: r.storage_key ? await storage.signedUrl(r.storage_key, { ttlSec: 600 }) : null,
    })));
}

async function resolveReport(actorId, reportId, { action, reason }) {
    if (action === 'dismiss') return moderation.dismiss(actorId, reportId);
    const { rows: [r] } = await db.query("SELECT target_type, target_id FROM content_reports WHERE id = $1 AND status = 'open'", [reportId]);
    if (!r) throw notFound('No open report with that id.');
    return moderation.takeDown(actorId, r.target_type, r.target_id, reason);
}

async function auditSearch({ before = null, action = null, actorId = null, targetId = null, limit = 100 } = {}) {
    const { rows } = await db.query(
        `SELECT id, actor_user_id, action, target_type, target_id, details, workspace_id, created_at FROM audit_logs
         WHERE ($1::bigint IS NULL OR id < $1) AND ($2::text IS NULL OR action LIKE $2 || '%') AND ($3::uuid IS NULL OR actor_user_id = $3)
           AND ($4::text IS NULL OR target_id = $4) ORDER BY id DESC LIMIT $5`,
        [before, action, actorId, targetId, limit],
    );
    return rows;
}

module.exports = { reconciliation, wallets, customers, products, teams, workflowRuns, cancelRun, timeline, notes, addNote, contentReports, resolveReport, auditSearch };
