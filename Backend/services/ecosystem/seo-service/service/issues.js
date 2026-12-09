'use strict';
const { query, transaction } = require('../db');
const { badRequest, notFound } = require('../utils/errors');

const COLUMNS = `i.id, i.site_id AS "siteId", s.name AS "siteName", i.check_id AS "checkId", i.url, i.subject,
    i.severity, i.message, i.evidence, i.status, i.assignee_id AS "assigneeId", m.email AS "assigneeEmail",
    i.first_seen_at AS "firstSeenAt", i.last_seen_at AS "lastSeenAt"`;
const FROM = 'FROM issues i JOIN sites s ON s.id = i.site_id LEFT JOIN members m ON m.user_id = i.assignee_id';
const PAGE = 50;

async function list({ siteId, status = 'open', severity, checkId, assigneeId, page = 1 }) {
    const where = [];
    const values = [];
    for (const [column, value] of [['i.site_id', siteId], ['i.status', status], ['i.severity', severity], ['i.check_id', checkId], ['i.assignee_id', assigneeId]]) {
        if (value) { values.push(value); where.push(`${column} = $${values.length}`); }
    }
    const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = (await query(`SELECT count(*)::int AS n FROM issues i ${filter}`, values)).rows[0].n;
    const { rows } = await query(
        `SELECT ${COLUMNS} ${FROM} ${filter}
         ORDER BY array_position(ARRAY['critical','high','medium','low'], i.severity), i.check_id, i.url
         LIMIT ${PAGE} OFFSET $${values.length + 1}`,
        [...values, (page - 1) * PAGE],
    );
    return { items: rows, total, page, pageSize: PAGE };
}

async function get(id) {
    const { rows } = await query(`SELECT ${COLUMNS} ${FROM} WHERE i.id = $1`, [id]);
    if (!rows[0]) throw notFound('Issue');
    const events = (await query(
        `SELECT e.id, e.kind, e.body, e.created_at AS "createdAt", m.email AS "actorEmail", e.actor
         FROM issue_events e LEFT JOIN members m ON m.user_id = e.actor WHERE e.issue_id = $1 ORDER BY e.id`, [id],
    )).rows;
    return { ...rows[0], events };
}

async function change(id, { status, assigneeId, comment }, userId) {
    await transaction(async (db) => {
        const found = await db.query('SELECT status, assignee_id FROM issues WHERE id = $1 FOR UPDATE', [id]);
        const issue = found.rows[0];
        if (!issue) throw notFound('Issue');
        const note = (kind, body) => db.query('INSERT INTO issue_events (issue_id, actor, kind, body) VALUES ($1, $2, $3, $4)', [id, userId, kind, body]);
        if (status && status !== issue.status) {
            await db.query('UPDATE issues SET status = $2 WHERE id = $1', [id, status]);
            await note('status', `${issue.status} → ${status}`);
        }
        if (assigneeId !== undefined && assigneeId !== issue.assignee_id) {
            let who = 'nobody';
            if (assigneeId) {
                const member = await db.query("SELECT email FROM members WHERE user_id = $1 AND active AND role <> 'client'", [assigneeId]);
                if (!member.rowCount) throw badRequest('That person is not an active team member.');
                who = member.rows[0].email;
            }
            await db.query('UPDATE issues SET assignee_id = $2 WHERE id = $1', [id, assigneeId]);
            await note('assigned', who);
        }
        if (comment) await note('comment', comment);
    });
    return get(id);
}

module.exports = { list, get, change };
