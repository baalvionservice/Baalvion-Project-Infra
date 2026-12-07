'use strict';
/** The free check: one page of any public website, for people without an account. */
const { createHmac } = require('node:crypto');
const { pool, systemTransaction } = require('../db');
const config = require('../config/appConfig');
const { runQuickCheck } = require('./engine');
const { score } = require('./score');
const { AppError, badRequest, notFound } = require('../utils/errors');

const busy = (message) => new AppError('BUSY', message, 503);
const limited = (message) => new AppError('DAILY_LIMIT', message, 429);
// Visitors with a check under way.
const running = new Set();

/** Like a site address, but the page itself is kept. */
function checkAddress(value) {
    let url;
    try {
        url = new URL(/^[a-z]+:\/\//i.test(value) ? value : `https://${value}`);
    } catch {
        throw badRequest('That is not a web address.');
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port
        || !url.hostname.includes('.') || /^[\d.]+$/.test(url.hostname) || url.hostname.startsWith('[')) {
        throw badRequest('Use a public website address such as https://example.com.');
    }
    url.hash = '';
    return url.href;
}

const visitorHash = (address) => createHmac('sha256', config.publicCheck.key).update(String(address)).digest('hex');

/** The business whose website carries the form, or a plain refusal. */
async function widget(key) {
    const { rows } = await pool.query(
        `SELECT id, COALESCE(brand_name, name) AS name, brand_color AS color, leads_monthly AS "leadsMonthly"
         FROM workspaces WHERE widget_key = $1`, [key],
    );
    if (!rows[0]) throw notFound('Form');
    return rows[0];
}

const hasRoom = async (db, business) => business.leadsMonthly === null || (await db.query(
    `SELECT count(*)::int AS n FROM leads WHERE workspace_id = $1 AND created_at >= date_trunc('month', now())`, [business.id],
)).rows[0].n < business.leadsMonthly;

/** What the same page looked like last time, so a fix can be seen to have worked. */
async function compare(id, url, createdAt, findings) {
    const { rows } = await pool.query(
        'SELECT score, result, created_at AS "createdAt" FROM public_checks WHERE url = $1 AND id <> $2 AND created_at < $3 ORDER BY created_at DESC LIMIT 1',
        [url, id, createdAt],
    );
    if (!rows[0]) return null;
    const key = (f) => `${f.checkId}|${f.subject}`;
    const now = new Set(findings.map(key));
    const before = new Set(rows[0].result.findings.map(key));
    return {
        score: rows[0].score,
        checkedAt: rows[0].createdAt,
        fixed: rows[0].result.findings.filter((f) => !now.has(key(f))),
        added: findings.filter((f) => !before.has(key(f))).map(key),
    };
}

async function read(id) {
    const { rows } = await pool.query('SELECT id, url, score, result, created_at AS "createdAt" FROM public_checks WHERE id = $1', [id]);
    const row = rows[0];
    if (!row) throw notFound('Report');
    const { findings, ...facts } = row.result;
    return { id: row.id, url: row.url, score: row.score, createdAt: row.createdAt, ...facts, findings, previous: await compare(row.id, row.url, row.createdAt, findings) };
}

/** Takes one of today's places before anything is done with it. */
async function claim(visitor) {
    await systemTransaction(async (db) => {
        // One at a time, so simultaneous requests cannot all see the same free place.
        await db.query("SELECT pg_advisory_xact_lock(hashtext('public_attempts'))");
        const { rows: [used] } = await db.query(
            `SELECT count(*) FILTER (WHERE visitor = $1)::int AS mine, count(*)::int AS total FROM public_attempts WHERE created_at > now() - interval '1 day'`,
            [visitor],
        );
        if (used.mine >= config.publicCheck.perVisitor) throw limited(`You have used your ${config.publicCheck.perVisitor} free checks for today.`);
        if (used.total >= config.publicCheck.perDay) throw limited('The free check has reached its limit for today. Try again tomorrow.');
        await db.query('INSERT INTO public_attempts (visitor) VALUES ($1)', [visitor]);
    });
}

/** The same page asked again within a few minutes gets the same answer. */
const recentCheck = async (url) => (await pool.query(
    `SELECT id, score FROM public_checks WHERE url = $1 AND created_at > now() - make_interval(secs => $2) ORDER BY created_at DESC LIMIT 1`,
    [url, config.publicCheck.reuseSeconds],
)).rows[0];

async function perform(url, visitor, workspaceId, engine, counted) {
    const recent = await recentCheck(url);
    // An enquiry costs a place even when the answer is already known.
    if (recent) {
        if (counted) await claim(visitor);
        return recent;
    }
    if (running.size >= config.publicCheck.concurrent) throw busy('Many people are checking right now. Try again in a minute.');
    if (running.has(visitor)) throw busy('Your last check is still running.');
    running.add(visitor);
    try {
        await claim(visitor);
        let result;
        try {
            result = await engine(url);
        } catch (err) {
            throw new AppError('CHECK_FAILED', err.message || 'The page could not be checked.', 422);
        }
        const health = score(result.findings, [result.url]);
        const { rows } = await pool.query(
            'INSERT INTO public_checks (url, score, result, visitor, workspace_id) VALUES ($1, $2, $3, $4, $5) RETURNING id, score',
            [url, health.score, JSON.stringify({ ...result, counts: health.counts }), visitor, workspaceId],
        );
        return rows[0];
    } finally {
        running.delete(visitor);
    }
}

/** Runs a check. With a form key and the visitor's consent, the business also receives their address. */
async function create({ url, widgetKey, email, consent }, address, { engine = runQuickCheck } = {}) {
    const target = checkAddress(url);
    let business = null;
    if (widgetKey) {
        if (!email || consent !== true) throw badRequest('Enter your email and agree to be contacted.');
        business = await widget(widgetKey);
        if (!(await hasRoom(pool, business))) throw limited('This form is not taking requests right now.');
    }
    const done = await perform(target, visitorHash(address), business?.id ?? null, engine, Boolean(business));
    if (business) {
        await systemTransaction(async (db) => {
            await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`leads:${business.id}`]);
            if (!(await hasRoom(db, business))) throw limited('This form is not taking requests right now.');
            await db.query(
                `INSERT INTO leads (workspace_id, email, url, score, check_id) SELECT $1, lower($2), $3, $4, $5
                 WHERE NOT EXISTS (SELECT 1 FROM leads WHERE workspace_id = $1 AND email = lower($2) AND url = $3 AND created_at > now() - interval '1 day')`,
                [business.id, email, target, done.score, done.id],
            );
        });
    }
    return { id: done.id };
}

async function prune() {
    await pool.query(`DELETE FROM public_checks WHERE created_at < now() - make_interval(days => $1)`, [config.publicCheck.keepDays]);
    await pool.query("DELETE FROM public_attempts WHERE created_at < now() - interval '2 days'");
}

module.exports = { checkAddress, create, read, widget, prune };
