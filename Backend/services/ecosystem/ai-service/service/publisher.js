'use strict';
// Run by the worker. Sends due posts to connected accounts. A call that may have made something
// public is never repeated: if its outcome is unknown the person is asked to look first.
const db = require('../db/pool');
const storage = require('./storage');
const social = require('./social');
const connectors = require('../social/connectors');
const platforms = require('../social/platforms');
const { SocialError } = require('../social/http');

const MAX_ATTEMPTS = 3;
const LEASE_SEC = 20 * 60;
const MAX_WAIT_MIN = 60;
const MAX_BYTES = 256 * 1024 * 1024;

async function claim(limit) {
    const { rows } = await db.query(
        `UPDATE post_targets SET next_attempt_at = now() + make_interval(secs => $2)
         WHERE id IN (SELECT id FROM post_targets WHERE status = 'publishing' AND next_attempt_at <= now() ORDER BY next_attempt_at LIMIT $1 FOR UPDATE SKIP LOCKED)
         RETURNING *`,
        [limit, LEASE_SEC],
    );
    return rows;
}

async function load(target) {
    const { rows: [post] } = await db.query('SELECT * FROM posts WHERE id = $1 AND deleted_at IS NULL', [target.post_id]);
    if (!post) return {};
    const { rows: [conn] } = await db.query(
        `SELECT c.*, p.handle, ${social.USABLE_SQL} AS usable FROM social_connections c JOIN social_profiles p ON p.id = c.profile_id JOIN social_platforms sp ON sp.platform = c.platform
         WHERE c.profile_id = $1 AND c.organization_id = $2 AND c.platform = $3`,
        [target.profile_id, post.organization_id, target.platform],
    );
    const { rows: media } = await db.query(
        `SELECT u.id, u.kind, u.content_type, u.bytes, u.storage_key FROM post_media m JOIN uploads u ON u.id = m.upload_id WHERE m.post_id = $1 AND u.deleted_at IS NULL ORDER BY m.position`,
        [post.id],
    );
    return { post, conn, media };
}

// What a connector is given: the text as composed and the files.
async function content(target, post, media) {
    const hashtags = target.hashtags ?? post.hashtags;
    return {
        title: (target.title ?? post.title).slice(0, platforms.get(target.platform).titleMax || 200),
        text: platforms.compose(target.body ?? post.body, hashtags),
        options: target.options || {},
        media: await Promise.all(media.map(async (m) => ({ id: m.id, kind: m.kind, contentType: m.content_type, bytes: Number(m.bytes), key: m.storage_key }))),
    };
}

async function readMedia(m) {
    if (m.bytes > MAX_BYTES) throw new SocialError('That file is too large to send; publish it by hand.');
    return { buffer: await storage.read(m.key), contentType: m.contentType };
}

// Platforms that fetch the file themselves need an address on the public internet.
async function publicUrls(list) {
    for (const m of list) {
        const url = await storage.signedUrl(m.key, { ttlSec: 6 * 3600 });
        const host = new URL(url).hostname;
        if (!url.startsWith('https://') || /^(localhost|127\.|10\.|192\.168\.)/.test(host)) {
            throw new SocialError('This platform fetches the file from us, and our file storage has no public address yet.');
        }
        m.publicUrl = url;
    }
}

async function event(c, target, organizationId, outcome, detail = null) {
    await c.query('INSERT INTO publish_events (target_id, organization_id, platform, outcome, detail) VALUES ($1, $2, $3, $4, $5)', [target.id, organizationId, target.platform, outcome, detail && String(detail).slice(0, 500)]);
}

const notify = (c, post, title, body) => c.query(
    "INSERT INTO notifications (user_id, kind, title, body, link) VALUES ($1, 'social.publish', $2, $3, $4)",
    [post.updated_by || post.created_by, title, body, `/dashboard/social/posts/${post.id}?ws=${post.organization_id}`],
);

// Records an outcome and lets the post's own status follow its platforms.
async function settle(target, post, status, { note = null, published = null, detail = null, outcome = status } = {}) {
    const posts = require('./posts');
    await db.tx(async (c) => {
        const { rowCount } = await c.query(
            `UPDATE post_targets SET status = $2, note = $3, error = $4, external_id = $5, published_url = $6, published_at = CASE WHEN $2 = 'published' THEN now() END,
                external_state = NULL, next_attempt_at = NULL, committed_at = NULL WHERE id = $1 AND status = 'publishing'`,
            [target.id, status, note, status === 'failed' ? detail : null, published?.externalId || null, published?.url || null],
        );
        if (!rowCount) return;
        await event(c, target, post.organization_id, outcome === 'due' ? 'manual' : outcome, detail || note);
        await posts.roll(c, post.id);
        const name = platforms.get(target.platform).name;
        if (status === 'published') await notify(c, post, `Published to ${name}`, `"${post.title}" is live.`);
        else if (status === 'failed') await notify(c, post, `Could not publish to ${name}`, detail);
        else await notify(c, post, `Publish to ${name} yourself`, note);
    });
}

async function attempt(target) {
    const { post, conn, media } = await load(target);
    if (!post) return;
    const connector = connectors.get(target.platform);
    const name = platforms.get(target.platform).name;
    const manual = (why) => settle(target, post, 'due', { note: why });

    // A worker died after the point of no return: nobody knows whether it went out.
    if (target.committed_at) {
        return settle(target, post, 'failed', { detail: `We lost contact while publishing. Check ${name} before trying again: it may already be there.` });
    }
    if (!conn) return manual('No connected account was chosen for this platform.');
    if (!conn.usable || !(await social.credentials(target.platform)).configured) return manual(`Automatic publishing to ${name} is switched off at the moment.`);
    if (conn.status !== 'connected') return manual(`Reconnect ${name}, or publish this one yourself.`);

    let committed = false;
    // Written before the call goes out, so another worker can see that it may have happened.
    const commit = async () => {
        await db.query('UPDATE post_targets SET committed_at = now() WHERE id = $1', [target.id]);
        committed = true;
    };
    try {
        const ready = await content(target, post, media);
        if (!target.external_state) {
            const reason = connector.cannot(ready);
            if (reason) return manual(reason);
        }
        const token = await social.tokenFor(conn);
        if (connector.needsPublicMedia && !target.external_state) await publicUrls(ready.media);
        const context = { account: { externalId: conn.external_id, handle: conn.handle }, token, post: ready, readMedia, commit };
        const result = target.external_state ? await connector.check({ ...context, state: target.external_state }) : await connector.publish(context);
        if (result.pending) {
            const since = target.external_state?.since || Date.now();
            if (Date.now() - since > MAX_WAIT_MIN * 60_000) {
                return settle(target, post, 'failed', { detail: `${name} was still processing after ${MAX_WAIT_MIN} minutes. Check ${name} before trying again.` });
            }
            await db.query(
                "UPDATE post_targets SET external_state = $2, committed_at = NULL, next_attempt_at = now() + make_interval(secs => $3) WHERE id = $1 AND status = 'publishing'",
                [target.id, JSON.stringify({ ...result.pending, since }), result.checkAfterSec || 30],
            );
            if (!target.external_state) await event(db, target, post.organization_id, 'processing');
            return;
        }
        const published = result.published || result;
        return settle(target, post, 'published', { published });
    } catch (err) {
        if (err.code === 'RECONNECT_NEEDED' || err.auth) {
            if (conn) await social.markReconnect(conn.id, err.message);
            return settle(target, post, 'failed', { detail: `Reconnect your ${name} account, then try again.` });
        }
        const known = err instanceof SocialError;
        if (!known) console.error(JSON.stringify({ evt: 'publish.internal_error', targetId: target.id, msg: err.message }));
        else console.warn(JSON.stringify({ evt: 'publish.failed', platform: target.platform, targetId: target.id, msg: err.message }));
        if (committed && (err.unknown || !known)) {
            return settle(target, post, 'failed', { detail: `${name} did not confirm. Check ${name} before trying again: the post may already be there.` });
        }
        const attempts = target.attempts + 1;
        if (known && err.retryable && attempts < MAX_ATTEMPTS) {
            await db.query(
                "UPDATE post_targets SET attempts = $2, committed_at = NULL, next_attempt_at = now() + make_interval(secs => $3) WHERE id = $1 AND status = 'publishing'",
                [target.id, attempts, 60 * 5 ** (attempts - 1)],
            );
            return event(db, target, post.organization_id, 'retry', err.message);
        }
        return settle(target, post, 'failed', { detail: known ? err.message : 'Something went wrong on our side.' });
    }
}

async function runOnce(limit = 5) {
    const due = await claim(limit);
    for (const t of due) await attempt(t).catch((err) => console.error(`[ai-worker] publish target=${t.id}`, err.message));
    return due.length;
}

module.exports = { runOnce, attempt, claim };
