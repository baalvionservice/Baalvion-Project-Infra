'use strict';
// Data-protection rights for Baalvion AI: a copy of everything held about a person, and erasure.
//
// Erasure keeps payments and the credit ledger (accounting records the law requires us to keep)
// but cuts every link from them to the person: the platform subject is replaced, prompts and
// files are removed, keys and webhooks are revoked. A later sign-in starts a new, unconnected
// account. The login identity itself lives in auth-service and is not touched here.
const crypto = require('node:crypto');
const db = require('../db/pool');
const storage = require('./storage');
const audit = require('./audit');
const grantMarkers = require('./grantMarkers');
const workspaces = require('./workspaces');
const razorpay = require('../billing/razorpay');
const { conflict } = require('../utils/errors');

async function exportData(userId) {
    const one = async (sql, args = [userId]) => (await db.query(sql, args)).rows;
    const [user, ledger, payments, subscriptions, jobs, projects, favorites, uploads, keys, hooks, notifications, coupons, billing] = await Promise.all([
        one('SELECT id, status, display_name, created_at FROM users WHERE id = $1'),
        one('SELECT entry_type, amount, balance_after, source, reason, created_at FROM credit_ledger WHERE user_id = $1 ORDER BY id'),
        one('SELECT id, purpose, reference, amount_minor, currency, status, refunded_minor, credits_granted, receipt_number, created_at FROM payments WHERE user_id = $1 ORDER BY created_at'),
        one('SELECT plan_code, status, current_period_start, current_period_end, cancel_at_period_end, created_at FROM subscriptions WHERE user_id = $1 ORDER BY created_at'),
        one('SELECT id, model_id, status, input, estimated_credits, charged_credits, error_message, created_at, completed_at FROM generation_jobs WHERE user_id = $1 ORDER BY created_at'),
        one('SELECT id, name, description, created_at FROM projects WHERE user_id = $1 AND deleted_at IS NULL'),
        one('SELECT output_id, created_at FROM favorites WHERE user_id = $1'),
        one('SELECT id, kind, content_type, bytes, original_name, storage_key, created_at FROM uploads WHERE user_id = $1 AND deleted_at IS NULL'),
        one('SELECT name, prefix, created_at, last_used_at, revoked_at FROM api_keys WHERE user_id = $1'),
        one('SELECT url, active, created_at FROM developer_webhooks WHERE user_id = $1'),
        one('SELECT kind, title, body, created_at, read_at FROM notifications WHERE user_id = $1 ORDER BY created_at'),
        one('SELECT coupon_code, redeemed_at FROM coupon_redemptions WHERE user_id = $1'),
        one('SELECT legal_name, gstin, address, state_code, updated_at FROM billing_profiles WHERE user_id = $1'),
    ]);
    const outputs = await one(
        'SELECT id, job_id, kind, content_type, bytes, width, height, text_content, storage_key, created_at FROM generation_outputs WHERE user_id = $1 AND deleted_at IS NULL ORDER BY created_at',
    );
    const teams = await one('SELECT o.name, o.kind, m.role, m.created_at AS joined_at FROM organization_members m JOIN organizations o ON o.id = m.organization_id WHERE m.user_id = $1');
    const mine = 'organization_id IN (SELECT id FROM organizations WHERE owner_id = $1 AND deleted_at IS NULL)';
    const [brandRows, snippetRows, postRows, profileRows, workflowRows] = await Promise.all([
        one(`SELECT name, tagline, description, voice, visual_style, language, colors, default_hashtags, descriptions, created_at FROM brands WHERE ${mine} AND deleted_at IS NULL`),
        one(`SELECT kind, name, body, created_at FROM brand_snippets WHERE ${mine}`),
        one(`SELECT title, body, hashtags, status, scheduled_at, created_at FROM posts WHERE ${mine} AND deleted_at IS NULL`),
        one(`SELECT platform, handle, created_at FROM social_profiles WHERE ${mine}`),
        one(`SELECT name, description, definition, created_at FROM workflows WHERE ${mine} AND deleted_at IS NULL`),
    ]);
    // Files are linked, not embedded: links last a day, long enough to download them.
    const withLinks = async (rows) => Promise.all(rows.map(async ({ storage_key: key, ...r }) => ({ ...r, download: key ? await storage.signedUrl(key, { ttlSec: 86_400 }) : null })));
    await audit.log(db, { actorId: userId, action: 'privacy.export', targetType: 'user', targetId: userId });
    return {
        exportedAt: new Date().toISOString(),
        controller: 'Baalvion Industries Private Limited',
        account: user[0] || null,
        billingProfile: billing[0] || null,
        credits: { ledger },
        payments,
        subscriptions,
        generations: jobs,
        outputs: await withLinks(outputs),
        uploads: await withLinks(uploads),
        projects,
        workspaces: teams,
        brands: brandRows,
        savedPrompts: snippetRows,
        socialPosts: postRows,
        socialAccounts: profileRows,
        workflows: workflowRows,
        favorites,
        apiKeys: keys,
        webhooks: hooks,
        notifications,
        couponRedemptions: coupons,
    };
}

// One export per ten minutes, so a stolen session cannot be used to hammer the export.
async function exportAllowed(userId) {
    const { rows } = await db.query(
        "SELECT 1 FROM audit_logs WHERE actor_user_id = $1 AND action = 'privacy.export' AND created_at > now() - interval '10 minutes' LIMIT 1",
        [userId],
    );
    return rows.length === 0;
}

async function erase(userId) {
    let abandoned = [];
    const removedKeys = await db.tx(async (c) => {
        const { rows: [u] } = await c.query('SELECT id, platform_subject, erased_at FROM users WHERE id = $1 FOR UPDATE', [userId]);
        if (!u || u.erased_at) return [];
        const { rows: live } = await c.query(
            "SELECT 1 FROM subscriptions WHERE user_id = $1 AND status IN ('authenticated','active','pending') AND NOT cancel_at_period_end",
            [userId],
        );
        if (live.length) throw conflict('Cancel your subscription before deleting your data, so you are not charged again.', 'SUBSCRIPTION_ACTIVE');
        const { rows: running } = await c.query("SELECT 1 FROM generation_jobs WHERE user_id = $1 AND status IN ('queued','submitted','running')", [userId]);
        if (running.length) throw conflict('Wait for your running generations to finish, then try again.', 'JOBS_RUNNING');

        // A team with other people in it cannot vanish because its owner leaves.
        const { rows: owned } = await c.query(
            `SELECT o.id, o.name, (SELECT COUNT(*) FROM organization_members m WHERE m.organization_id = o.id)::int AS members
             FROM organizations o WHERE o.owner_id = $1 AND o.deleted_at IS NULL`,
            [userId],
        );
        const busy = owned.filter((w) => w.members > 1);
        if (busy.length) throw conflict(`Transfer ownership of, or delete, your team "${busy[0].name}" first.`, 'TEAM_OWNERSHIP');

        // A checkout that was opened and never paid charges nothing, and must not block erasure.
        ({ rows: abandoned } = await c.query("UPDATE subscriptions SET status = 'expired', updated_at = now() WHERE user_id = $1 AND status = 'created' RETURNING provider_subscription_id", [userId]));
        await grantMarkers.remember(c, userId, u.platform_subject);

        // Their own workspaces go entirely. Files they added to someone else's team stay with it.
        const { rows: files } = await c.query(
            `SELECT storage_key FROM generation_outputs WHERE user_id = $1 AND storage_key IS NOT NULL
             UNION SELECT storage_key FROM uploads WHERE (user_id = $1 AND workspace_id IS NULL) OR workspace_id = ANY($2)`,
            [userId, owned.map((w) => w.id)],
        );
        await c.query('INSERT INTO storage_deletions (storage_key) SELECT unnest($1::text[]) ON CONFLICT DO NOTHING', [files.map((f) => f.storage_key)]);

        // Unspent credits are forfeited through the ledger, so the books still balance.
        const { rows: buckets } = await c.query("SELECT id, remaining, source FROM credit_buckets WHERE user_id = $1 AND remaining > 0 FOR UPDATE", [userId]);
        for (const b of buckets) {
            await c.query('UPDATE credit_buckets SET remaining = 0 WHERE id = $1', [b.id]);
            await c.query(
                "INSERT INTO credit_ledger (user_id, entry_type, amount, balance_after, bucket_id, source, reason) VALUES ($1, 'revoke', $2, 0, $3, $4, 'Account data erased at the owner''s request')",
                [userId, -Number(b.remaining), b.id, b.source],
            );
        }

        await c.query('DELETE FROM content_reports WHERE reporter_id = $1', [userId]);
        await c.query('DELETE FROM support_notes WHERE user_id = $1', [userId]);
        await c.query('DELETE FROM user_preferences WHERE user_id = $1', [userId]);
        await c.query('DELETE FROM favorites WHERE user_id = $1', [userId]);
        for (const w of owned) await workspaces.purge(c, w.id);
        await c.query('DELETE FROM project_items WHERE project_id IN (SELECT id FROM projects WHERE user_id = $1) OR output_id IN (SELECT id FROM generation_outputs WHERE user_id = $1)', [userId]);
        await c.query('UPDATE projects SET name = $2, description = NULL, deleted_at = COALESCE(deleted_at, now()) WHERE user_id = $1 AND workspace_id IS NULL', [userId, 'erased']);
        await c.query("UPDATE generation_outputs SET storage_key = NULL, text_content = NULL, deleted_at = COALESCE(deleted_at, now()) WHERE user_id = $1", [userId]);
        await c.query('DELETE FROM uploads WHERE user_id = $1 AND (workspace_id IS NULL OR workspace_id = ANY($2))', [userId, owned.map((w) => w.id)]);
        await c.query('DELETE FROM organization_members WHERE user_id = $1', [userId]);
        await c.query(`UPDATE generation_jobs SET input = '{"erased": true}'::jsonb, error_message = NULL, idempotency_key = NULL WHERE user_id = $1`, [userId]);
        await c.query('UPDATE api_keys SET revoked_at = COALESCE(revoked_at, now()), name = $2 WHERE user_id = $1', [userId, 'erased']);
        await c.query('UPDATE developer_webhooks SET active = false, url = $2, disabled_at = COALESCE(disabled_at, now()) WHERE user_id = $1', [userId, 'https://erased.invalid/']);
        await c.query("UPDATE workflow_runs SET inputs = '{}', status = CASE WHEN status IN ('running','waiting_approval') THEN 'canceled' ELSE status END WHERE started_by = $1", [userId]);
        await c.query('UPDATE workflow_run_steps SET output = NULL, error = NULL WHERE run_id IN (SELECT id FROM workflow_runs WHERE started_by = $1)', [userId]);
        await c.query('DELETE FROM notifications WHERE user_id = $1', [userId]);
        await c.query('DELETE FROM billing_profiles WHERE user_id = $1', [userId]);
        await c.query(
            "UPDATE users SET platform_subject = $2, display_name = NULL, status = 'DEACTIVATED', erased_at = now(), updated_at = now() WHERE id = $1",
            [userId, `erased:${crypto.randomUUID()}`],
        );
        await audit.log(c, { actorId: null, action: 'privacy.erase', targetType: 'user', targetId: userId, details: { files: files.length, creditsForfeited: buckets.reduce((s, b) => s + Number(b.remaining), 0) } });
        return files.map((f) => f.storage_key);
    });
    // So that nobody can complete that checkout afterwards.
    for (const s of abandoned) {
        if (!razorpay.isConfigured()) break;
        await razorpay.cancelSubscription(s.provider_subscription_id, false).catch((err) => console.warn(`[ai] could not cancel abandoned subscription ${s.provider_subscription_id}: ${err.message}`));
    }
    // Best effort now; anything that fails stays queued for the worker.
    await drainDeletions({ keys: removedKeys });
    return { erased: true };
}

async function drainDeletions({ limit = 100, keys = null } = {}) {
    const { rows } = keys
        ? await db.query('SELECT storage_key FROM storage_deletions WHERE storage_key = ANY($1)', [keys])
        : await db.query('SELECT storage_key FROM storage_deletions ORDER BY created_at LIMIT $1', [limit]);
    let done = 0;
    for (const { storage_key: key } of rows) {
        try {
            await storage.remove(key);
            await db.query('DELETE FROM storage_deletions WHERE storage_key = $1', [key]);
            done += 1;
        } catch (err) {
            await db.query('UPDATE storage_deletions SET attempts = attempts + 1, last_error = $2 WHERE storage_key = $1', [key, String(err.message).slice(0, 300)]);
        }
    }
    return done;
}

module.exports = { exportData, exportAllowed, erase, drainDeletions, purgeExpiredMarkers: grantMarkers.purgeExpired };
