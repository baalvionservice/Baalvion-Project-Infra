'use strict';
// Figures read from the platforms. Only what a platform returns is stored; a figure it does not
// give stays empty and is shown as such, never as zero.
const db = require('../db/pool');
const social = require('./social');
const workspaces = require('./workspaces');
const connectors = require('../social/connectors');
const platforms = require('../social/platforms');

const FIGURES = ['views', 'reach', 'likes', 'comments', 'shares', 'saves', 'clicks'];
const TRACK_DAYS = 30;

const whole = (v) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Math.max(0, Math.trunc(Number(v))));

async function collect(limit = 50) {
    const done = { posts: 0, accounts: 0, errors: 0 };
    // Once every six hours per post for a month after publishing.
    const { rows: targets } = await db.query(
        `SELECT t.id, t.platform, t.external_id, c.id AS connection_id, c.access_ciphertext, c.refresh_ciphertext, c.expires_at, c.external_id AS account_id, c.platform AS connection_platform
         FROM post_targets t JOIN social_connections c ON c.profile_id = t.profile_id AND c.status = 'connected'
         JOIN social_platforms sp ON sp.platform = c.platform AND ${social.USABLE_SQL}
         LEFT JOIN LATERAL (SELECT MAX(fetched_at) AS at FROM post_metrics m WHERE m.target_id = t.id) m ON true
         WHERE t.status = 'published' AND t.external_id IS NOT NULL AND t.published_at > now() - make_interval(days => $2)
           AND (m.at IS NULL OR m.at < now() - interval '6 hours')
         ORDER BY m.at NULLS FIRST LIMIT $1`,
        [limit, TRACK_DAYS],
    );
    for (const t of targets) {
        const connector = connectors.get(t.platform);
        if (!connector?.metrics) continue;
        try {
            const token = await social.tokenFor({ ...t, id: t.connection_id, platform: t.connection_platform });
            const m = await connector.metrics({ token, externalId: t.external_id, account: { externalId: t.account_id } });
            const values = FIGURES.map((f) => whole(m[f]));
            await db.query(
                `INSERT INTO post_metrics (target_id, day, ${FIGURES.join(', ')}) VALUES ($1, current_date, ${FIGURES.map((_, i) => `$${i + 2}`).join(', ')})
                 ON CONFLICT (target_id, day) DO UPDATE SET ${FIGURES.map((f) => `${f} = EXCLUDED.${f}`).join(', ')}, fetched_at = now()`,
                [t.id, ...values],
            );
            done.posts += 1;
        } catch (err) {
            done.errors += 1;
            console.warn(`[ai-worker] metrics ${t.platform} target=${t.id}: ${err.message}`);
        }
    }
    const { rows: accounts } = await db.query(
        `SELECT c.* FROM social_connections c JOIN social_platforms sp ON sp.platform = c.platform WHERE c.status = 'connected' AND ${social.USABLE_SQL}
           AND NOT EXISTS (SELECT 1 FROM follower_snapshots f WHERE f.connection_id = c.id AND f.day = current_date) LIMIT $1`,
        [limit],
    );
    for (const a of accounts) {
        const connector = connectors.get(a.platform);
        if (!connector?.followers) continue;
        try {
            const token = await social.tokenFor(a);
            const n = whole(await connector.followers({ token, account: { externalId: a.external_id } }));
            if (n === null) continue;
            await db.query('INSERT INTO follower_snapshots (connection_id, day, followers) VALUES ($1, current_date, $2) ON CONFLICT DO NOTHING', [a.id, n]);
            done.accounts += 1;
        } catch (err) {
            done.errors += 1;
            console.warn(`[ai-worker] followers ${a.platform}: ${err.message}`);
        }
    }
    return done;
}

const number = (v) => (v === null || v === undefined ? null : Number(v));

async function report(userId, ws, { days = 30 } = {}) {
    const w = await workspaces.access(userId, ws, 'read');
    const { rows: posts } = await db.query(
        `SELECT p.id AS post_id, p.title, t.id AS target_id, t.platform, t.published_at, t.published_url, m.*
         FROM post_targets t JOIN posts p ON p.id = t.post_id
         LEFT JOIN LATERAL (SELECT * FROM post_metrics x WHERE x.target_id = t.id ORDER BY day DESC LIMIT 1) m ON true
         WHERE p.organization_id = $1 AND p.deleted_at IS NULL AND t.status = 'published' AND t.published_at > now() - make_interval(days => $2)
         ORDER BY t.published_at DESC LIMIT 200`,
        [w.id, days],
    );
    const { rows: accounts } = await db.query(
        `SELECT c.platform, p.handle, c.status,
                (SELECT followers FROM follower_snapshots f WHERE f.connection_id = c.id ORDER BY day DESC LIMIT 1) AS followers,
                (SELECT followers FROM follower_snapshots f WHERE f.connection_id = c.id AND f.day <= current_date - $2::int ORDER BY day DESC LIMIT 1) AS before,
                (SELECT json_agg(json_build_object('day', day, 'followers', followers) ORDER BY day) FROM follower_snapshots f WHERE f.connection_id = c.id AND day > current_date - $2::int) AS history
         FROM social_connections c JOIN social_profiles p ON p.id = c.profile_id WHERE c.organization_id = $1 ORDER BY c.platform, p.handle`,
        [w.id, days],
    );
    return {
        days,
        accounts: accounts.map((a) => ({
            platform: a.platform, name: platforms.get(a.platform)?.name, handle: a.handle, status: a.status, followers: number(a.followers),
            change: a.followers !== null && a.before !== null ? Number(a.followers) - Number(a.before) : null,
            history: (a.history || []).map((h) => ({ day: h.day, followers: Number(h.followers) })),
        })),
        posts: posts.map((r) => ({
            postId: r.post_id, title: r.title, platform: r.platform, publishedAt: r.published_at, url: r.published_url, fetchedAt: r.fetched_at || null,
            ...Object.fromEntries(FIGURES.map((f) => [f, number(r[f])])),
        })),
        // Which platforms give figures at all, so an empty column can be explained.
        provides: Object.fromEntries(connectors.names().map((n) => [n, { posts: Boolean(connectors.get(n).metrics), followers: Boolean(connectors.get(n).followers) }])),
    };
}

module.exports = { collect, report, FIGURES };
