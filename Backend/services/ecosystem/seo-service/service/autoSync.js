'use strict';
/** Once a day, brings in Google data for every site that has it set up. */
const { pool, inWorkspace } = require('../db');
const search = require('./search');
const googleAuth = require('../google/auth');

async function runOne({ connected = () => googleAuth.status().connected, sync = search } = {}) {
    if (!connected()) return false;
    // Claimed before the call, so a property Google refuses is tried once a day and not every tick.
    const { rows } = await pool.query(
        `INSERT INTO snapshots (site_id, kind, data)
         SELECT s.id, 'autoSync', '{}'::jsonb FROM sites s JOIN workspaces w ON w.id = s.workspace_id AND w.internal
         WHERE (s.gsc_property IS NOT NULL OR s.ga4_property_id IS NOT NULL) AND NOT EXISTS (
             SELECT 1 FROM snapshots a WHERE a.site_id = s.id AND a.kind = 'autoSync' AND a.fetched_at > now() - interval '1 day')
         LIMIT 1
         ON CONFLICT (site_id, kind) DO UPDATE SET fetched_at = now()
         RETURNING site_id AS "siteId"`,
    );
    if (!rows[0]) return false;
    const { siteId } = rows[0];
    const site = (await pool.query('SELECT workspace_id, gsc_property, ga4_property_id FROM sites WHERE id = $1', [siteId])).rows[0];
    for (const [wanted, run] of [[site.gsc_property, 'syncSearch'], [site.ga4_property_id, 'syncTraffic']]) {
        if (!wanted) continue;
        try {
            await inWorkspace({ id: site.workspace_id, internal: true }, () => sync[run](siteId));
        } catch (err) {
            console.error('[seo] daily sync failed', run, err.code || err.name);
        }
    }
    return true;
}

module.exports = { runOne };
