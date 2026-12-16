'use strict';
// Keeps stored YouTube data inside what YouTube's developer policies allow (see docs/research-platform/YOUTUBE_POLICY_AND_QUOTA.md
// and DATA_RETENTION.md). Stored API data must be refreshed or deleted within 30 days. Statistical numbers may be kept longer
// (up to 36 months) ONLY if Google has approved our Analytics & Reporting use case: that approval is a deliberate switch,
// RESEARCH_DERIVED_METRICS_APPROVED=true, never assumed. Text such as titles and tags always follows the 30-day rule.
//
// Safe by design: batches, idempotent, dry run (RESEARCH_RETENTION_DRY_RUN=true counts and deletes nothing), counts logged.
// The scheduled copy runs with RESEARCH_RETENTION=on, or with RESEARCH_AUTO=true.
// Loaded on first use so the pure policy() can be unit-tested without a database or service configuration.
const models = () => require('../models');

const DAY = 86_400_000;
const num = (v, fallback, lo, hi) => { const n = Number.parseInt(v, 10); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback; };

/** The windows in force. Pure. */
const policy = (env = process.env) => {
    const storage_days = num(env.RESEARCH_RETENTION_DAYS, 30, 1, 30); // never above YouTube's 30-day limit
    const approved = env.RESEARCH_DERIVED_METRICS_APPROVED === 'true';
    const stats_days = approved ? num(env.RESEARCH_STATS_RETENTION_DAYS, 1095, storage_days, 1095) : storage_days; // 1095 days = 36 months
    return { storage_days, stats_days, approved, dry_run: env.RESEARCH_RETENTION_DRY_RUN === 'true', batch: num(env.RESEARCH_RETENTION_BATCH, 5000, 100, 50000) };
};

/** Whether the scheduled copy should run. Pure. */
const scheduled = (env = process.env) => env.RESEARCH_RETENTION === 'on' || env.RESEARCH_AUTO === 'true';

const iso = (ms) => new Date(ms).toISOString();

/** Runs `sql` (must select/limit by :batch) until a batch comes back short. In a dry run it only counts. */
const batched = async (label, { select, change }, repl, p, counts) => {
    if (p.dry_run) {
        const [[{ n }]] = await models().sequelize.query(`SELECT count(*)::int AS n FROM (${select}) q`, { replacements: { ...repl, batch: 1_000_000_000 } });
        counts[label] = n;
        return;
    }
    let total = 0;
    for (let guard = 0; guard < 10_000; guard += 1) {
        const [, meta] = await models().sequelize.query(change, { replacements: { ...repl, batch: p.batch } });
        const n = meta?.rowCount ?? 0;
        total += n;
        if (n < p.batch) break;
    }
    counts[label] = total;
};

const del = (table, where) => ({
    select: `SELECT id FROM brand.${table} WHERE ${where} LIMIT :batch`,
    change: `DELETE FROM brand.${table} WHERE id IN (SELECT id FROM brand.${table} WHERE ${where} LIMIT :batch)`,
});
const strip = (table, set, where) => ({
    select: `SELECT id FROM brand.${table} WHERE ${where} LIMIT :batch`,
    change: `UPDATE brand.${table} SET ${set} WHERE id IN (SELECT id FROM brand.${table} WHERE ${where} LIMIT :batch)`,
});

/**
 * One pass. Returns the counts per rule. `revoke` is injectable for tests; by default a stale connection's token is revoked at Google
 * on a best-effort basis before its data is deleted.
 */
const run = async ({ now = Date.now(), env = process.env, revoke } = {}) => {
    const p = policy(env);
    const storageCut = iso(now - p.storage_days * DAY);
    const statsCut = iso(now - p.stats_days * DAY);
    const statsDay = statsCut.slice(0, 10);
    const counts = { dry_run: p.dry_run, storage_days: p.storage_days, stats_days: p.stats_days };

    // Statistics: kept for the stats window. Text inside them (titles, tags) only for the storage window.
    await batched('snapshot_text_stripped', strip('media_research_snapshots', "recent = '[]'::jsonb", "taken_at < :storageCut AND recent <> '[]'::jsonb"), { storageCut }, p, counts);
    await batched('snapshots_deleted', del('media_research_snapshots', 'taken_at < :statsCut'), { statsCut }, p, counts);
    await batched('scan_text_stripped', strip('media_research_scans', "top = '[]'::jsonb", "scanned_at < :storageCut AND top <> '[]'::jsonb"), { storageCut }, p, counts);
    await batched('scans_deleted', del('media_research_scans', 'scanned_at < :statsCut'), { statsCut }, p, counts);
    await batched('explore_cache_deleted', del('media_research_explores', 'explored_at < :storageCut'), { storageCut }, p, counts);
    // Numbers derived from YouTube data and the creator's own authorised analytics.
    await batched('keyword_checks_deleted', del('media_research_saved_checks', 'checked_at < :statsCut'), { statsCut }, p, counts);
    await batched('rank_checks_deleted', del('media_research_rank_checks', 'checked_at < :statsCut'), { statsCut }, p, counts);
    await batched('analytics_days_deleted', del('media_research_connection_days', 'day < :statsDay'), { statsDay }, p, counts);
    // Titles and names that came from YouTube and have not been refreshed inside the storage window.
    await batched('rank_labels_masked', strip('media_research_rank_tracks', 'target_label = target_id, updated_at = :nowIso', 'updated_at < :storageCut AND target_label <> target_id'), { storageCut, nowIso: iso(now) }, p, counts);
    await batched('channels_deleted', del('media_research_channels', 'updated_at < :storageCut AND NOT EXISTS (SELECT 1 FROM brand.media_research_user_tracks u WHERE u.channel_id = media_research_channels.id)'), { storageCut }, p, counts);
    await batched('channel_names_masked', strip('media_research_channels', 'title = youtube_id, handle = NULL, country = NULL, updated_at = :nowIso', 'updated_at < :storageCut AND title <> youtube_id'), { storageCut, nowIso: iso(now) }, p, counts);

    // Connections that have not synced for the storage window: the creator probably revoked access at Google, or the token died.
    // YouTube requires their data to go. The token is revoked best-effort, then the connection and (by cascade) its numbers are deleted.
    const stale = await models().sequelize.query('SELECT id, token_enc FROM brand.media_research_connections WHERE COALESCE(last_synced_at, created_at) < :storageCut ORDER BY id LIMIT :batch', { replacements: { storageCut, batch: p.batch }, type: models().sequelize.QueryTypes.SELECT });
    counts.connections_deleted = stale.length;
    if (!p.dry_run && stale.length) {
        const google = revoke ? null : require('./googleChannels');
        for (const c of stale) {
            try { await (revoke ? revoke(c) : google.revoke(google.unseal(c.token_enc))); } catch { /* already revoked or unreadable: deletion still happens */ }
        }
        await models().sequelize.query('DELETE FROM brand.media_research_connections WHERE id IN (:ids)', { replacements: { ids: stale.map((c) => c.id) } });
    }
    return counts;
};

let last = null;
/** The scheduled entry point: never throws, logs the counts. */
const runLogged = async () => {
    try {
        last = { at: new Date().toISOString(), ...(await run()) };
        console.log('[BaalvionMedia] retention', JSON.stringify(last));
    } catch (err) { console.error('[BaalvionMedia] retention failed:', err.message); }
    return last;
};

module.exports = { policy, scheduled, run, runLogged, lastRun: () => last };
