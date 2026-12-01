'use strict';
// X API v2: OAuth 2.0 with PKCE, chunked media upload and posting. Read from docs.x.com on
// 2026-11-30. Posting through this API is a paid product.
const { call, SocialError, basic, tokensFrom } = require('../http');

const API = 'https://api.x.com';
const SCOPES = ['tweet.read', 'tweet.write', 'users.read', 'media.write', 'offline.access'];
const CHUNK = 4 * 1024 * 1024;
const grant = async (creds, form) => tokensFrom((await call('X', 'POST', `${API}/2/oauth2/token`, { headers: { Authorization: basic(creds.client_id, creds.client_secret) }, form })).json);

const categoryOf = (m) => (m.kind === 'video' ? 'tweet_video' : 'tweet_image');

async function upload(token, media, readMedia) {
    const { buffer, contentType } = await readMedia(media);
    const init = (await call('X', 'POST', `${API}/2/media/upload/initialize`, { token, json: { media_type: contentType, total_bytes: buffer.length, media_category: categoryOf(media) } })).json?.data;
    if (!init?.id) throw new SocialError('X did not accept the file.');
    for (let i = 0; i * CHUNK < buffer.length; i += 1) {
        const form = new FormData();
        form.set('segment_index', String(i));
        form.set('media', new Blob([buffer.subarray(i * CHUNK, (i + 1) * CHUNK)]), 'chunk');
        await call('X', 'POST', `${API}/2/media/upload/${init.id}/append`, { token, form });
    }
    const done = (await call('X', 'POST', `${API}/2/media/upload/${init.id}/finalize`, { token })).json?.data;
    return { id: init.id, processing: done?.processing_info || null };
}

async function tweet(token, text, mediaIds, commit) {
    await commit();
    const r = (await call('X', 'POST', `${API}/2/tweets`, { token, json: { ...(text ? { text } : {}), ...(mediaIds.length ? { media: { media_ids: mediaIds } } : {}) } })).json?.data;
    if (!r?.id) throw new SocialError('X did not say what was posted.', { unknown: true });
    return { externalId: r.id, url: `https://x.com/i/status/${r.id}` };
}

module.exports = {
    id: 'x',
    scopes: SCOPES,
    pkce: true,
    authorizeUrl({ creds, redirectUri, state, challenge }) {
        const u = new URL('https://x.com/i/oauth2/authorize');
        u.search = new URLSearchParams({ response_type: 'code', client_id: creds.client_id, redirect_uri: redirectUri, scope: SCOPES.join(' '), state, code_challenge: challenge, code_challenge_method: 'S256' }).toString();
        return u.toString();
    },
    exchange: ({ creds, code, redirectUri, verifier }) => grant(creds, { grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: verifier }),
    refresh: ({ creds, refreshToken }) => grant(creds, { grant_type: 'refresh_token', refresh_token: refreshToken }),
    async accounts({ tokens }) {
        const me = (await call('X', 'GET', `${API}/2/users/me`, { token: tokens.accessToken })).json?.data;
        return me?.id ? [{ externalId: me.id, handle: me.username || me.name }] : [];
    },
    cannot: (post) => {
        const videos = post.media.filter((m) => m.kind === 'video').length;
        return videos && post.media.length > 1 ? 'X takes one video, or up to four images.' : null;
    },
    async publish({ token, post, readMedia, commit }) {
        const uploads = [];
        for (const m of post.media) uploads.push(await upload(token, m, readMedia));
        const waiting = uploads.find((u) => u.processing && u.processing.state !== 'succeeded');
        if (waiting) return { pending: { mediaIds: uploads.map((u) => u.id), waitingFor: waiting.id }, checkAfterSec: waiting.processing.check_after_secs || 30 };
        return tweet(token, post.text, uploads.map((u) => u.id), commit);
    },
    async check({ token, state, post, commit }) {
        const info = (await call('X', 'GET', `${API}/2/media/upload`, { token, query: { command: 'STATUS', media_id: state.waitingFor } })).json?.data?.processing_info;
        if (info?.state === 'failed') throw new SocialError('X could not process the video.');
        if (info && info.state !== 'succeeded') return { pending: state, checkAfterSec: info.check_after_secs || 30 };
        return { published: await tweet(token, post.text, state.mediaIds, commit) };
    },
    async metrics({ token, externalId }) {
        const m = (await call('X', 'GET', `${API}/2/tweets/${externalId}`, { token, query: { 'tweet.fields': 'public_metrics' } })).json?.data?.public_metrics || {};
        const shares = m.retweet_count === undefined && m.quote_count === undefined ? undefined : (m.retweet_count || 0) + (m.quote_count || 0);
        return { views: m.impression_count, likes: m.like_count, comments: m.reply_count, shares, saves: m.bookmark_count };
    },
    followers: async ({ token }) => (await call('X', 'GET', `${API}/2/users/me`, { token, query: { 'user.fields': 'public_metrics' } })).json?.data?.public_metrics?.followers_count,
};
