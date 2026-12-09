'use strict';
/** The enquiries a workspace received through its free-check form, and how that form looks. */
const { query, currentWorkspace } = require('../db');
const { notFound } = require('../utils/errors');

async function settings() {
    const { rows } = await query(
        `SELECT widget_key AS "widgetKey", name, brand_name AS "brandName", brand_color AS "brandColor", leads_monthly AS "leadsMonthly"
         FROM workspaces WHERE id = $1`, [currentWorkspace().id],
    );
    return rows[0];
}

async function change({ brandName, brandColor }) {
    await query(
        `UPDATE workspaces SET brand_name = CASE WHEN $2::boolean THEN $3 ELSE brand_name END,
                brand_color = CASE WHEN $4::boolean THEN $5 ELSE brand_color END WHERE id = $1`,
        [currentWorkspace().id, brandName !== undefined, brandName || null, brandColor !== undefined, brandColor || null],
    );
    return settings();
}

const list = async () => (await query(
    'SELECT id, email, url, score, check_id AS "reportId", created_at AS "createdAt" FROM leads ORDER BY created_at DESC LIMIT 500',
)).rows;

async function remove(id) {
    const { rowCount } = await query('DELETE FROM leads WHERE id = $1', [id]);
    if (!rowCount) throw notFound('Enquiry');
    return { removed: true };
}

module.exports = { settings, change, list, remove };
