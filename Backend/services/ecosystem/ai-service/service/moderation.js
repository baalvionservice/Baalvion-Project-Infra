'use strict';
// Content checks and reports: a list of terms staff maintain (empty by default) and, when switched
// on, a classifier. Providers apply their own safety filters as well.
const db = require('../db/pool');
const settings = require('./settings');
const audit = require('./audit');
const deletions = require('./deletions');
const classifier = require('./classifier');
const { AppError, notFound, conflict } = require('../utils/errors');

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function screenText(...texts) {
    const text = texts.filter((t) => typeof t === 'string').join('\n');
    await screenTerms(text);
    await classifier.text(text);
}

async function screenTerms(text) {
    const terms = await settings.get('moderation_blocked_terms');
    if (!terms?.length) return;
    // Whole words only, so a blocked term does not catch an innocent word that contains it.
    const hit = terms.some((t) => new RegExp(`(^|[^\\p{L}\\p{N}])${escape(t)}($|[^\\p{L}\\p{N}])`, 'iu').test(text));
    if (hit) throw new AppError('CONTENT_NOT_ALLOWED', 'This text is not allowed by our content rules.', 400);
}

async function assertNotBlocked(sha256) {
    const { rows } = await db.query('SELECT 1 FROM blocked_hashes WHERE sha256 = $1', [sha256]);
    if (rows.length) throw new AppError('CONTENT_NOT_ALLOWED', 'This file was removed by our team and cannot be uploaded again.', 400);
}

const TABLE = { output: 'generation_outputs', upload: 'uploads' };

// Removing hides the item, deletes the stored file and refuses the same bytes in future.
async function takeDown(actorId, targetType, targetId, reason) {
    const table = TABLE[targetType];
    let key = null;
    await db.tx(async (c) => {
        const { rows: [item] } = await c.query(`SELECT * FROM ${table} WHERE id = $1 FOR UPDATE`, [targetId]);
        if (!item || (item.deleted_at && !item.storage_key)) throw notFound('That item no longer exists.');
        if (item.sha256) {
            await c.query('INSERT INTO blocked_hashes (sha256, reason, blocked_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [item.sha256, reason, actorId]);
        }
        key = item.storage_key;
        if (key) await deletions.queue(c, key);
        await c.query(`UPDATE ${table} SET deleted_at = COALESCE(deleted_at, now())${targetType === 'output' ? ', storage_key = NULL, text_content = NULL' : ''} WHERE id = $1`, [targetId]);
        await c.query("UPDATE content_reports SET status = 'removed', resolved_by = $3, resolved_at = now() WHERE target_type = $1 AND target_id = $2 AND status = 'open'", [targetType, targetId, actorId]);
        await audit.log(c, { actorId, action: `moderation.remove_${targetType}`, targetType, targetId, details: { reason } });
    });
    await deletions.now([key]);
}

// People can report what they can see: their own results, and files shared with their team.
async function report(userId, { targetType, targetId, reason }, canSee) {
    if (!(await canSee(userId, targetType, targetId))) throw notFound('That item was not found.');
    const { rowCount } = await db.query(
        'INSERT INTO content_reports (reporter_id, target_type, target_id, reason) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
        [userId, targetType, targetId, reason],
    );
    if (!rowCount) throw conflict('You have already reported this.');
}

async function openReports() {
    const { rows } = await db.query(
        `SELECT r.id, r.target_type, r.target_id, r.reason, r.created_at, r.reporter_id,
                COALESCE(o.storage_key, u.storage_key) AS storage_key, COALESCE(o.content_type, u.content_type) AS content_type
         FROM content_reports r
         LEFT JOIN generation_outputs o ON r.target_type = 'output' AND o.id = r.target_id
         LEFT JOIN uploads u ON r.target_type = 'upload' AND u.id = r.target_id
         WHERE r.status = 'open' ORDER BY r.created_at LIMIT 100`,
    );
    return rows;
}

async function dismiss(actorId, reportId) {
    const { rowCount } = await db.query("UPDATE content_reports SET status = 'dismissed', resolved_by = $2, resolved_at = now() WHERE id = $1 AND status = 'open'", [reportId, actorId]);
    if (!rowCount) throw notFound('No open report with that id.');
    await audit.log(db, { actorId, action: 'moderation.dismiss_report', targetType: 'report', targetId: reportId });
}

module.exports = { screenText, assertNotBlocked, takeDown, report, openReports, dismiss };
