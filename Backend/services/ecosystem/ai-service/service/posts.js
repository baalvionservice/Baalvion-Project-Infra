'use strict';
// Drafting, preparing per platform, scheduling and tracking posts. When a post falls due it is sent
// to the platforms with a connected account (service/publisher.js); for the rest the customer is
// asked to publish it and then mark it done.
const db = require('../db/pool');
const storage = require('./storage');
const workspaces = require('./workspaces');
const content = require('./content');
const moderation = require('./moderation');
const platforms = require('../social/platforms');
const { upcomingSlots } = require('../social/schedule');
const { badRequest, notFound, conflict } = require('../utils/errors');

const MAX_QUEUE_LOOKAHEAD = 500;

const cleanTags = (tags) => [...new Set((tags || []).map((t) => String(t).trim().replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '')).filter(Boolean))];

async function mediaFor(postIds) {
    if (!postIds.length) return new Map();
    const { rows } = await db.query(
        `SELECT m.post_id, u.id, u.kind, u.content_type, u.width, u.height, u.storage_key, u.title, u.original_name
         FROM post_media m JOIN uploads u ON u.id = m.upload_id WHERE m.post_id = ANY($1) AND u.deleted_at IS NULL ORDER BY m.post_id, m.position`,
        [postIds],
    );
    const map = new Map();
    for (const r of rows) {
        if (!map.has(r.post_id)) map.set(r.post_id, []);
        map.get(r.post_id).push({ id: r.id, kind: r.kind, contentType: r.content_type, width: r.width, height: r.height, name: r.title || r.original_name, url: await storage.signedUrl(r.storage_key) });
    }
    return map;
}

function presentTarget(t, post, media) {
    const title = t.title ?? post.title;
    const body = t.body ?? post.body;
    const hashtags = t.hashtags ?? post.hashtags;
    return {
        id: t.id, platform: t.platform, profileId: t.profile_id,
        override: { title: t.title, body: t.body, hashtags: t.hashtags },
        // Exactly what would be pasted into the platform.
        text: platforms.compose(body, hashtags),
        title: platforms.get(t.platform)?.titleMax ? title : null,
        problems: platforms.check(t.platform, { title, body, hashtags, media }),
        status: t.status, publishedUrl: t.published_url, publishedAt: t.published_at, error: t.error, note: t.note, options: t.options,
        automatic: Boolean(t.connection_status === 'connected'),
    };
}

async function hydrate(rows) {
    const ids = rows.map((r) => r.id);
    const media = await mediaFor(ids);
    const { rows: targets } = ids.length ? await db.query(
        `SELECT t.*, c.status AS connection_status FROM post_targets t LEFT JOIN social_connections c ON c.profile_id = t.profile_id
         WHERE t.post_id = ANY($1) ORDER BY t.platform`, [ids]) : { rows: [] };
    return rows.map((p) => {
        const m = media.get(p.id) || [];
        return {
            id: p.id, title: p.title, body: p.body, hashtags: p.hashtags, status: p.status, scheduledAt: p.scheduled_at,
            brandId: p.brand_id, queueId: p.queue_id, revision: p.revision, createdAt: p.created_at, updatedAt: p.updated_at,
            media: m,
            targets: targets.filter((t) => t.post_id === p.id).map((t) => presentTarget(t, p, m)),
        };
    });
}

async function row(workspaceId, postId, client = db) {
    const { rows: [p] } = await client.query('SELECT * FROM posts WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL', [postId, workspaceId]);
    if (!p) throw notFound('Post not found.');
    return p;
}

async function list(userId, ws, { status = null, platform = null, from = null, to = null, q = null, limit = 100 } = {}) {
    const w = await workspaces.access(userId, ws, 'read');
    const { rows } = await db.query(
        `SELECT p.* FROM posts p WHERE p.organization_id = $1 AND p.deleted_at IS NULL
           AND ($2::text IS NULL OR p.status = $2)
           AND ($3::text IS NULL OR EXISTS (SELECT 1 FROM post_targets t WHERE t.post_id = p.id AND t.platform = $3))
           AND ($4::timestamptz IS NULL OR p.scheduled_at >= $4) AND ($5::timestamptz IS NULL OR p.scheduled_at < $5)
           AND ($6::text IS NULL OR p.title ILIKE '%' || $6 || '%' OR p.body ILIKE '%' || $6 || '%')
         ORDER BY p.scheduled_at NULLS LAST, p.updated_at DESC LIMIT $7`,
        [w.id, status, platform, from, to, q, limit],
    );
    return hydrate(rows);
}

async function get(userId, ws, postId) {
    const w = await workspaces.access(userId, ws, 'read');
    return (await hydrate([await row(w.id, postId)]))[0];
}

async function setMedia(client, w, userId, postId, uploadIds) {
    for (const id of uploadIds) await content.fileRow(w, userId, id);
    await client.query('DELETE FROM post_media WHERE post_id = $1', [postId]);
    for (const [i, id] of [...new Set(uploadIds)].entries()) await client.query('INSERT INTO post_media (post_id, upload_id, position) VALUES ($1, $2, $3)', [postId, id, i]);
}

async function setTargets(client, w, postId, targets) {
    for (const t of targets) {
        if (!platforms.get(t.platform)) throw badRequest(`Unknown platform "${t.platform}".`);
        if (t.profileId) {
            const { rows } = await client.query('SELECT 1 FROM social_profiles WHERE id = $1 AND organization_id = $2 AND platform = $3', [t.profileId, w.id, t.platform]);
            if (!rows.length) throw badRequest('That account does not belong to this workspace and platform.');
        }
    }
    // Published targets are a record of something that happened; editing leaves them alone.
    await client.query("DELETE FROM post_targets WHERE post_id = $1 AND status <> 'published' AND NOT (platform = ANY($2))", [postId, targets.map((t) => t.platform)]);
    for (const t of targets) {
        await client.query(
            `INSERT INTO post_targets (post_id, platform, profile_id, title, body, hashtags, options) VALUES ($1, $2, $3, $4, $5, $6, $7)
             ON CONFLICT (post_id, platform) DO UPDATE SET profile_id = EXCLUDED.profile_id, title = EXCLUDED.title, body = EXCLUDED.body, hashtags = EXCLUDED.hashtags, options = EXCLUDED.options
             WHERE post_targets.status <> 'published'`,
            [postId, t.platform, t.profileId || null, t.title ?? null, t.body ?? null, t.hashtags ? cleanTags(t.hashtags) : null, JSON.stringify(t.options || {})],
        );
    }
}

async function assertBrand(w, brandId) {
    if (!brandId) return;
    const { rows } = await db.query('SELECT 1 FROM brands WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL', [brandId, w.id]);
    if (!rows.length) throw badRequest('Brand not found.');
}

const screen = (input) => moderation.screenText(input.title, input.body, ...(input.hashtags || []), ...(input.targets || []).flatMap((t) => [t.title, t.body, ...(t.hashtags || [])]));

async function create(userId, ws, input) {
    const w = await workspaces.access(userId, ws, 'write');
    await screen(input);
    await assertBrand(w, input.brandId);
    const id = await db.tx(async (c) => {
        const { rows: [p] } = await c.query(
            'INSERT INTO posts (organization_id, brand_id, title, body, hashtags, created_by, updated_by) VALUES ($1, $2, $3, $4, $5, $6, $6) RETURNING id',
            [w.id, input.brandId || null, input.title, input.body || '', cleanTags(input.hashtags), userId],
        );
        await setMedia(c, w, userId, p.id, input.mediaIds || []);
        await setTargets(c, w, p.id, input.targets || []);
        return p.id;
    });
    return get(userId, w.id, id);
}

// A post being sent cannot change under the worker's feet.
async function assertIdle(client, postId) {
    const { rows } = await client.query("SELECT 1 FROM post_targets WHERE post_id = $1 AND status = 'publishing'", [postId]);
    if (rows.length) throw conflict('This post is being published. Wait for it to finish.', 'PUBLISHING');
}

async function update(userId, ws, postId, input) {
    const w = await workspaces.access(userId, ws, 'write');
    await screen(input);
    await assertBrand(w, input.brandId);
    await db.tx(async (c) => {
        const { rows: [p] } = await c.query('SELECT * FROM posts WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL FOR UPDATE', [postId, w.id]);
        if (!p) throw notFound('Post not found.');
        if (p.status === 'published') throw conflict('A published post cannot be edited. Duplicate it to make a new one.');
        await assertIdle(c, postId);
        if (input.revision !== undefined && input.revision !== p.revision) throw conflict('Someone else changed this post. Reload it before saving.', 'STALE_REVISION');
        await c.query(
            `UPDATE posts SET title = COALESCE($2, title), body = COALESCE($3, body), hashtags = COALESCE($4, hashtags),
                brand_id = CASE WHEN $5 THEN $6::uuid ELSE brand_id END, revision = revision + 1, updated_by = $7, updated_at = now() WHERE id = $1`,
            [postId, input.title ?? null, input.body ?? null, input.hashtags ? cleanTags(input.hashtags) : null, input.brandId !== undefined, input.brandId || null, userId],
        );
        if (input.mediaIds) await setMedia(c, w, userId, postId, input.mediaIds);
        if (input.targets) await setTargets(c, w, postId, input.targets);
    });
    return get(userId, w.id, postId);
}

// A post can only be scheduled when every platform it targets would accept it.
async function assertReady(post) {
    if (!post.targets.length) throw badRequest('Choose at least one platform first.');
    const problems = post.targets.filter((t) => t.status !== 'published').flatMap((t) => t.problems.map((p) => `${platforms.get(t.platform).name}: ${p}`));
    if (problems.length) throw badRequest('Fix these before scheduling.', { targets: problems });
}

async function setSchedule(client, postId, userId, when, queueId = null) {
    await client.query("UPDATE posts SET status = 'scheduled', scheduled_at = $2, queue_id = $3, revision = revision + 1, updated_by = $4, updated_at = now() WHERE id = $1", [postId, when, queueId, userId]);
    await client.query("UPDATE post_targets SET status = 'pending', error = NULL, note = NULL, attempts = 0, committed_at = NULL, external_state = NULL WHERE post_id = $1 AND status <> 'published'", [postId]);
}

async function schedule(userId, ws, postId, { at }) {
    const w = await workspaces.access(userId, ws, 'write');
    const post = await get(userId, w.id, postId);
    if (post.status === 'published') throw conflict('This post is already published.');
    await assertIdle(db, postId);
    await assertReady(post);
    const when = new Date(at);
    if (when.getTime() < Date.now() - 60_000) throw badRequest('Choose a time in the future.', { at: ['In the past.'] });
    await setSchedule(db, postId, userId, when);
    await workspaces.log(db, w.id, userId, 'post.schedule', { postId, at: when });
    return get(userId, w.id, postId);
}

// Puts the post in the queue's next free slot.
async function enqueue(userId, ws, postId, queueId) {
    const w = await workspaces.access(userId, ws, 'write');
    const post = await get(userId, w.id, postId);
    if (post.status === 'published') throw conflict('This post is already published.');
    await assertIdle(db, postId);
    await assertReady(post);
    await db.tx(async (c) => {
        const { rows: [q] } = await c.query('SELECT * FROM publishing_queues WHERE id = $1 AND organization_id = $2 FOR UPDATE', [queueId, w.id]);
        if (!q) throw notFound('Queue not found.');
        const { rows: taken } = await c.query("SELECT scheduled_at FROM posts WHERE queue_id = $1 AND id <> $2 AND deleted_at IS NULL AND status IN ('scheduled', 'due')", [queueId, postId]);
        const busy = new Set(taken.map((t) => new Date(t.scheduled_at).getTime()));
        const free = upcomingSlots(q.slots, w.timezone, new Date(), busy.size + MAX_QUEUE_LOOKAHEAD).find((s) => !busy.has(s.getTime()));
        if (!free) throw conflict('That queue has no free slot in the coming year.');
        await setSchedule(c, postId, userId, free, queueId);
        await workspaces.log(c, w.id, userId, 'post.queue', { postId, at: free });
    });
    return get(userId, w.id, postId);
}

async function unschedule(userId, ws, postId) {
    const w = await workspaces.access(userId, ws, 'write');
    const p = await row(w.id, postId);
    if (!['scheduled', 'due', 'failed'].includes(p.status)) throw conflict('This post is not scheduled.');
    await assertIdle(db, postId);
    await db.query("UPDATE posts SET status = 'draft', scheduled_at = NULL, queue_id = NULL, revision = revision + 1, updated_at = now() WHERE id = $1", [postId]);
    await db.query("UPDATE post_targets SET status = 'pending', error = NULL WHERE post_id = $1 AND status <> 'published'", [postId]);
    return get(userId, w.id, postId);
}

// The post's status follows its targets once any of them has an outcome.
async function roll(client, postId) {
    const { rows } = await client.query('SELECT status FROM post_targets WHERE post_id = $1', [postId]);
    const all = rows.map((r) => r.status);
    if (all.length && all.every((s) => s === 'published')) await client.query("UPDATE posts SET status = 'published', updated_at = now() WHERE id = $1", [postId]);
    else if (all.includes('failed') && !all.some((s) => ['due', 'pending', 'publishing'].includes(s))) await client.query("UPDATE posts SET status = 'failed', updated_at = now() WHERE id = $1", [postId]);
}

// The customer published it themselves, or tried and could not.
async function record(userId, ws, postId, targetId, { outcome, url, error }) {
    const w = await workspaces.access(userId, ws, 'write');
    await row(w.id, postId);
    await db.tx(async (c) => {
        const { rows: [t] } = await c.query('SELECT * FROM post_targets WHERE id = $1 AND post_id = $2 FOR UPDATE', [targetId, postId]);
        if (!t) throw notFound('Platform not found on this post.');
        if (t.status === 'published') throw conflict('Already marked as published.');
        if (t.status === 'publishing') throw conflict('This is being published automatically. Wait for it to finish.', 'PUBLISHING');
        await c.query(
            `UPDATE post_targets SET status = $2, published_url = $3, published_at = CASE WHEN $2 = 'published' THEN now() END, error = $4 WHERE id = $1`,
            [targetId, outcome, outcome === 'published' ? url || null : null, outcome === 'failed' ? error || 'Not published' : null],
        );
        await roll(c, postId);
        await workspaces.log(c, w.id, userId, `post.marked_${outcome}`, { postId, platform: t.platform });
    });
    return get(userId, w.id, postId);
}

// Sends a failed platform again. The person has been told to check the platform first.
async function retry(userId, ws, postId, targetId) {
    const w = await workspaces.access(userId, ws, 'write');
    await row(w.id, postId);
    await db.tx(async (c) => {
        const { rows: [t] } = await c.query(
            `SELECT t.*, c.status AS connection_status FROM post_targets t LEFT JOIN social_connections c ON c.profile_id = t.profile_id WHERE t.id = $1 AND t.post_id = $2 FOR UPDATE OF t`,
            [targetId, postId],
        );
        if (!t) throw notFound('Platform not found on this post.');
        if (t.status !== 'failed') throw conflict('Only a failed publish can be tried again.');
        if (t.connection_status !== 'connected') throw badRequest('Reconnect the account first, or publish this one yourself.');
        await c.query("UPDATE post_targets SET status = 'publishing', error = NULL, note = NULL, attempts = 0, committed_at = NULL, external_state = NULL, next_attempt_at = now() WHERE id = $1", [targetId]);
        await c.query("UPDATE posts SET status = 'due', updated_at = now() WHERE id = $1", [postId]);
        await workspaces.log(c, w.id, userId, 'post.retry', { postId, platform: t.platform });
    });
    return get(userId, w.id, postId);
}

async function duplicate(userId, ws, postId) {
    const source = await get(userId, ws, postId);
    return create(userId, ws, {
        title: `${source.title} (copy)`.slice(0, 200), body: source.body, hashtags: source.hashtags, brandId: source.brandId,
        mediaIds: source.media.map((m) => m.id),
        targets: source.targets.map((t) => ({ platform: t.platform, profileId: t.profileId, options: t.options, ...t.override })),
    });
}

async function remove(userId, ws, postId) {
    const w = await workspaces.access(userId, ws, 'write');
    await row(w.id, postId);
    await assertIdle(db, postId);
    await db.query('UPDATE posts SET deleted_at = now() WHERE id = $1', [postId]);
    await workspaces.log(db, w.id, userId, 'post.delete', { postId });
}

// Run by the worker. Platforms with a connected account are queued for sending; the rest are handed
// to the post's author.
async function releaseDue(limit = 100) {
    return db.tx(async (c) => {
        const { rows } = await c.query(
            `SELECT p.id, p.title, p.updated_by, p.created_by, p.organization_id FROM posts p
             WHERE p.status = 'scheduled' AND p.deleted_at IS NULL AND p.scheduled_at <= now() ORDER BY p.scheduled_at LIMIT $1 FOR UPDATE SKIP LOCKED`,
            [limit],
        );
        for (const p of rows) {
            await c.query("UPDATE posts SET status = 'due', updated_at = now() WHERE id = $1", [p.id]);
            await c.query(
                `UPDATE post_targets t SET status = 'publishing', next_attempt_at = now() FROM social_connections c, social_platforms sp
                 WHERE t.post_id = $1 AND t.status = 'pending' AND c.profile_id = t.profile_id AND c.status = 'connected' AND sp.platform = t.platform AND (sp.enabled OR (sp.allow_testing AND c.testing))`,
                [p.id],
            );
            const { rowCount: byHand } = await c.query("UPDATE post_targets SET status = 'due' WHERE post_id = $1 AND status = 'pending'", [p.id]);
            if (byHand) {
                await c.query("INSERT INTO notifications (user_id, kind, title, body, link) VALUES ($1, 'social.due', $2, $3, $4)",
                    [p.updated_by || p.created_by, 'Time to publish a post', `"${p.title}" is due. Publish it on each platform, then mark it done.`, `/dashboard/social/posts/${p.id}?ws=${p.organization_id}`]);
            }
        }
        return rows.length;
    });
}

// ---- queues, accounts, hashtag sets ---------------------------------------------------------

async function queues(userId, ws) {
    const w = await workspaces.access(userId, ws, 'read');
    const { rows } = await db.query('SELECT id, name, slots FROM publishing_queues WHERE organization_id = $1 ORDER BY name', [w.id]);
    return rows.map((q) => ({ ...q, timezone: w.timezone, next: upcomingSlots(q.slots, w.timezone, new Date(), 3) }));
}

async function saveQueue(userId, ws, queueId, { name, slots }) {
    const w = await workspaces.access(userId, ws, 'write');
    if (queueId) {
        const { rowCount } = await db.query('UPDATE publishing_queues SET name = $3, slots = $4 WHERE id = $1 AND organization_id = $2', [queueId, w.id, name, JSON.stringify(slots)]);
        if (!rowCount) throw notFound('Queue not found.');
    } else {
        await db.query('INSERT INTO publishing_queues (organization_id, name, slots, created_by) VALUES ($1, $2, $3, $4)', [w.id, name, JSON.stringify(slots), userId]);
    }
    return queues(userId, w.id);
}

async function removeQueue(userId, ws, queueId) {
    const w = await workspaces.access(userId, ws, 'write');
    const { rowCount } = await db.query('DELETE FROM publishing_queues WHERE id = $1 AND organization_id = $2', [queueId, w.id]);
    if (!rowCount) throw notFound('Queue not found.');
}

async function profiles(userId, ws) {
    const w = await workspaces.access(userId, ws, 'read');
    const { rows } = await db.query(
        `SELECT p.id, p.platform, p.handle, p.created_at, c.status, c.last_error, c.connected_at FROM social_profiles p LEFT JOIN social_connections c ON c.profile_id = p.id
         WHERE p.organization_id = $1 ORDER BY p.platform, p.handle`, [w.id]);
    return rows.map((r) => ({ id: r.id, platform: r.platform, handle: r.handle, connected: r.status === 'connected', connection: r.status, problem: r.last_error, connectedAt: r.connected_at, createdAt: r.created_at }));
}

async function addProfile(userId, ws, { platform, handle }) {
    const w = await workspaces.access(userId, ws, 'write');
    if (!platforms.get(platform)) throw badRequest('Unknown platform.');
    try {
        await db.query('INSERT INTO social_profiles (organization_id, platform, handle, created_by) VALUES ($1, $2, $3, $4)', [w.id, platform, handle.replace(/^@/, ''), userId]);
    } catch (err) {
        if (err.code === '23505') throw conflict('That account is already listed.');
        throw err;
    }
    return profiles(userId, w.id);
}

async function removeProfile(userId, ws, profileId) {
    const w = await workspaces.access(userId, ws, 'write');
    const { rows: connected } = await db.query('SELECT 1 FROM social_connections WHERE profile_id = $1 AND organization_id = $2', [profileId, w.id]);
    if (connected.length) throw conflict('Disconnect this account first.', 'CONNECTED');
    const { rowCount } = await db.query('DELETE FROM social_profiles WHERE id = $1 AND organization_id = $2', [profileId, w.id]);
    if (!rowCount) throw notFound('Account not found.');
}

async function hashtagSets(userId, ws) {
    const w = await workspaces.access(userId, ws, 'read');
    const { rows } = await db.query('SELECT id, name, tags FROM hashtag_sets WHERE organization_id = $1 ORDER BY name', [w.id]);
    return rows;
}

async function saveHashtagSet(userId, ws, { name, tags }) {
    const w = await workspaces.access(userId, ws, 'write');
    const clean = cleanTags(tags);
    if (!clean.length) throw badRequest('Add at least one hashtag.');
    await moderation.screenText(name, ...clean);
    await db.query(
        `INSERT INTO hashtag_sets (organization_id, name, tags, created_by) VALUES ($1, $2, $3, $4)
         ON CONFLICT (organization_id, name) DO UPDATE SET tags = EXCLUDED.tags`,
        [w.id, name, clean, userId],
    );
    return hashtagSets(userId, w.id);
}

async function removeHashtagSet(userId, ws, setId) {
    const w = await workspaces.access(userId, ws, 'write');
    const { rowCount } = await db.query('DELETE FROM hashtag_sets WHERE id = $1 AND organization_id = $2', [setId, w.id]);
    if (!rowCount) throw notFound('Not found.');
}

module.exports = {
    list, get, create, update, schedule, enqueue, unschedule, record, retry, duplicate, remove, releaseDue, roll,
    queues, saveQueue, removeQueue, profiles, addProfile, removeProfile, hashtagSets, saveHashtagSet, removeHashtagSet, cleanTags,
};
