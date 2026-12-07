'use strict';
/**
 * The action plan. It ranks what to fix first with rules anyone can read, keeps the fixes the team
 * approved, lets the next audit confirm them, and then shows what the numbers did afterwards.
 * It changes nothing on the website itself, and it does not predict rankings.
 */
const { query, transaction } = require('../db');
const sites = require('./sites');
const { badRequest, conflict, notFound } = require('../utils/errors');

const LINKS = 'link-ideas';
const SEVERITY = { critical: 8, high: 5, medium: 2, low: 1 };
const EFFORT = { easy: 1, medium: 2, hard: 3 };
// How much work a fix usually is. A check not listed counts as medium.
const EASY = ['missing-title', 'title-too-short', 'title-too-long', 'missing-meta-description', 'meta-description-too-long', 'images-missing-alt', 'missing-lang',
    'missing-viewport', 'missing-charset', 'missing-doctype', 'missing-canonical', 'missing-open-graph', 'missing-og-image', 'noindex', 'noindex-header', 'nofollow',
    'robots-blocks-search', 'robots-blocks-ai-search', 'first-image-lazy-loaded', 'links-without-text', 'generic-anchor-text'];
const HARD = ['deep-dom', 'wide-dom-node', 'content-needs-scripts', 'html-over-2mb', 'uses-frames', 'mixed-content', 'thin-content'];
const WINDOW_DAYS = 28;
const DAY = 24 * 60 * 60 * 1000;

const effortOf = (checkId) => (EASY.includes(checkId) ? 'easy' : HARD.includes(checkId) ? 'hard' : 'medium');
const clean = (url) => String(url || '').split('#')[0].replace(/\/$/, '').toLowerCase();

/**
 * Orders fixes. Each is worth more when it is more serious, touches more pages and (where Search
 * Console is connected) touches pages people actually arrive on, and less when it takes more work.
 * Nothing here forecasts traffic.
 */
function rank(groups, clicksByPage = new Map()) {
    return groups.map((g) => {
        const pages = Math.max(1, g.count);
        const arrivals = (g.urls || []).reduce((sum, u) => sum + (clicksByPage.get(clean(u)) || 0), 0);
        const reach = 1 + Math.log2(pages);
        const traffic = clicksByPage.size ? 1 + Math.min(2, Math.log10(1 + arrivals / 10)) : 1;
        const effort = effortOf(g.checkId);
        return { ...g, effort, arrivals: clicksByPage.size ? arrivals : null, priority: (SEVERITY[g.severity] * reach * traffic) / EFFORT[effort] };
    }).sort((a, b) => b.priority - a.priority || a.checkId.localeCompare(b.checkId));
}

async function clicksByPage(siteId) {
    const row = (await query("SELECT data FROM snapshots WHERE site_id = $1 AND kind = 'searchPages'", [siteId])).rows[0];
    return new Map((row?.data || []).map((r) => [clean(r.key), Number(r.clicks) || 0]));
}

const searchTotals = async (db, siteId, from, to) => (await db.query(
    `SELECT COALESCE(sum(clicks), 0)::int AS clicks, COALESCE(sum(impressions), 0)::int AS impressions, count(*)::int AS days
     FROM search_daily WHERE site_id = $1 AND day >= $2::date AND day < $3::date`, [siteId, from, to],
)).rows[0];

async function groupsOf(siteId) {
    const open = (await query(
        `SELECT check_id AS "checkId", severity, min(message) AS message, count(*)::int AS count, (array_agg(url ORDER BY url))[1:200] AS urls
         FROM issues WHERE site_id = $1 AND status = 'open' GROUP BY check_id, severity`, [siteId],
    )).rows;
    const ideas = (await query("SELECT data -> 'linkIdeas' AS ideas FROM snapshots WHERE site_id = $1 AND kind = 'pages'", [siteId])).rows[0]?.ideas || [];
    if (ideas.length) {
        const targets = [...new Set(ideas.map((i) => i.target))];
        open.push({ checkId: LINKS, severity: 'medium', message: 'Pages that few others link to are mentioned by other pages without a link.', count: targets.length, urls: targets });
    }
    return open;
}

const COLUMNS = `id, check_id AS "checkId", status, approved_by AS "approvedBy", approved_at AS "approvedAt", done_at AS "doneAt",
    verified_at AS "verifiedAt", baseline, result`;

/** What the numbers did since a fix was confirmed. Only said once a full window has passed. */
async function impactOf(db, siteId, action) {
    if (action.status !== 'verified' || !action.result) return null;
    const verified = new Date(action.verifiedAt);
    const days = Math.floor((Date.now() - verified.getTime()) / DAY);
    const out = { scoreBefore: action.baseline.score ?? null, scoreAfter: action.result.score ?? null, openBefore: action.baseline.open, openAfter: action.result.open, waitedDays: days, search: null };
    if (action.baseline.clicks != null && days >= WINDOW_DAYS) {
        const after = await searchTotals(db, siteId, verified.toISOString().slice(0, 10), new Date(verified.getTime() + WINDOW_DAYS * DAY).toISOString().slice(0, 10));
        if (after.days >= WINDOW_DAYS * 0.75) out.search = { clicksBefore: action.baseline.clicks, clicksAfter: after.clicks, impressionsBefore: action.baseline.impressions, impressionsAfter: after.impressions, days: WINDOW_DAYS };
    }
    return out;
}

async function plan(siteId) {
    await sites.get(siteId);
    const proposals = rank(await groupsOf(siteId), await clicksByPage(siteId));
    const actions = (await query(`SELECT ${COLUMNS} FROM actions WHERE site_id = $1 ORDER BY approved_at DESC LIMIT 60`, [siteId])).rows;
    const live = new Set(actions.filter((a) => a.status === 'approved' || a.status === 'done').map((a) => a.checkId));
    for (const a of actions) a.impact = await impactOf({ query }, siteId, a);
    return {
        proposals: proposals.filter((p) => !live.has(p.checkId)).map(({ urls, ...p }) => ({ ...p, examples: urls.slice(0, 5) })),
        actions,
        connected: (await clicksByPage(siteId)).size > 0,
    };
}

async function approve(siteId, checkId, userId) {
    const proposal = rank(await groupsOf(siteId)).find((p) => p.checkId === checkId);
    if (!proposal) throw badRequest('There is nothing open for that fix.');
    const latest = (await query("SELECT score FROM audits WHERE site_id = $1 AND status = 'done' ORDER BY finished_at DESC LIMIT 1", [siteId])).rows[0];
    const today = new Date();
    const search = await searchTotals({ query }, siteId, new Date(today.getTime() - WINDOW_DAYS * DAY).toISOString().slice(0, 10), today.toISOString().slice(0, 10));
    const baseline = { score: latest?.score ?? null, open: proposal.count, clicks: search.days ? search.clicks : null, impressions: search.days ? search.impressions : null, takenAt: today.toISOString() };
    const { rows } = await query(
        `INSERT INTO actions (site_id, check_id, approved_by, targets, baseline) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (site_id, check_id) WHERE status IN ('approved', 'done') DO NOTHING RETURNING ${COLUMNS}`,
        [siteId, checkId, userId, JSON.stringify(checkId === LINKS ? proposal.urls : []), JSON.stringify(baseline)],
    );
    if (!rows[0]) throw conflict('That fix is already approved.');
    return rows[0];
}

const NEXT = { done: ['approved'], dismissed: ['approved', 'done'] };

async function move(actionId, status) {
    if (!Object.hasOwn(NEXT, status)) throw badRequest('That is not a change you can make.');
    const { rows } = await query(
        `UPDATE actions SET status = $2, done_at = CASE WHEN $2 = 'done' THEN now() ELSE done_at END
         WHERE id = $1 AND status = ANY($3::text[]) RETURNING ${COLUMNS}`, [actionId, status, NEXT[status]],
    );
    if (rows[0]) return rows[0];
    const found = await query('SELECT 1 FROM actions WHERE id = $1', [actionId]);
    if (!found.rowCount) throw notFound('Action');
    throw conflict('That fix is not in a state that allows this.');
}

/**
 * Run inside the audit's own transaction, after its issues and link ideas are stored. An approved
 * fix is confirmed when the audit finds nothing left of it.
 */
async function confirm(db, audit, health, ideas) {
    const live = (await db.query("SELECT id, check_id, targets FROM actions WHERE site_id = $1 AND status IN ('approved', 'done')", [audit.siteId])).rows;
    for (const a of live) {
        let remaining;
        if (a.check_id === LINKS) {
            const stillMissing = new Set(ideas.map((i) => i.target));
            remaining = a.targets.filter((t) => stillMissing.has(t)).length;
        } else {
            remaining = (await db.query("SELECT count(*)::int AS n FROM issues WHERE site_id = $1 AND check_id = $2 AND status = 'open'", [audit.siteId, a.check_id])).rows[0].n;
        }
        if (remaining === 0) {
            await db.query(
                "UPDATE actions SET status = 'verified', verified_at = now(), verified_audit = $2, result = $3 WHERE id = $1",
                [a.id, audit.id, JSON.stringify({ score: health.score, open: 0 })],
            );
        }
    }
}

module.exports = { plan, approve, move, confirm, rank, effortOf, LINKS };
