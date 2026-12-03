'use strict';
// YouTube Data API v3. Sign-in and resumable upload read from developers.google.com on 2026-11-30.
const { call, SocialError, tokensFrom } = require('../http');

const SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly'];
const API = 'https://www.googleapis.com/youtube/v3';
const token_ = (form) => call('Google', 'POST', 'https://oauth2.googleapis.com/token', { form });

module.exports = {
    id: 'youtube',
    scopes: SCOPES,
    authorizeUrl({ creds, redirectUri, state }) {
        const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
        u.search = new URLSearchParams({ client_id: creds.client_id, redirect_uri: redirectUri, response_type: 'code', scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent', state }).toString();
        return u.toString();
    },
    exchange: async ({ creds, code, redirectUri }) => tokensFrom((await token_({ code, client_id: creds.client_id, client_secret: creds.client_secret, redirect_uri: redirectUri, grant_type: 'authorization_code' })).json),
    refresh: async ({ creds, refreshToken }) => tokensFrom((await token_({ refresh_token: refreshToken, client_id: creds.client_id, client_secret: creds.client_secret, grant_type: 'refresh_token' })).json),
    revoke: ({ token }) => call('Google', 'POST', 'https://oauth2.googleapis.com/revoke', { form: { token } }),
    async accounts({ tokens }) {
        const r = (await call('YouTube', 'GET', `${API}/channels`, { token: tokens.accessToken, query: { part: 'snippet', mine: true } })).json;
        return (r?.items || []).map((c) => ({ externalId: c.id, handle: c.snippet?.title || c.id }));
    },
    cannot: (post) => (post.media.length !== 1 || post.media[0].kind !== 'video' ? 'YouTube takes one video.' : null),
    async publish({ token, post, readMedia, commit }) {
        const { buffer, contentType } = await readMedia(post.media[0]);
        const start = await call('YouTube', 'POST', 'https://www.googleapis.com/upload/youtube/v3/videos', {
            token, query: { uploadType: 'resumable', part: 'snippet,status' },
            headers: { 'X-Upload-Content-Length': String(buffer.length), 'X-Upload-Content-Type': contentType },
            json: { snippet: { title: post.title, description: post.text, categoryId: '22' }, status: { privacyStatus: post.options.privacy === 'private' ? 'private' : 'public', selfDeclaredMadeForKids: Boolean(post.options.madeForKids) } },
        });
        const session = start.headers.get('location');
        if (!session || new URL(session).hostname !== 'www.googleapis.com') throw new SocialError('YouTube did not start the upload.', { retryable: true });
        await commit();
        const r = (await call('YouTube', 'PUT', session, { token, headers: { 'Content-Type': contentType }, body: buffer, timeoutMs: 15 * 60_000 })).json;
        if (!r?.id) throw new SocialError('YouTube did not say what was uploaded.', { unknown: true });
        return { externalId: r.id, url: `https://youtu.be/${r.id}` };
    },
    async metrics({ token, externalId }) {
        const s = (await call('YouTube', 'GET', `${API}/videos`, { token, query: { part: 'statistics', id: externalId } })).json?.items?.[0]?.statistics || {};
        return { views: s.viewCount, likes: s.likeCount, comments: s.commentCount };
    },
    async followers({ token, account }) {
        const s = (await call('YouTube', 'GET', `${API}/channels`, { token, query: { part: 'statistics', id: account.externalId } })).json?.items?.[0]?.statistics;
        return s?.hiddenSubscriberCount ? undefined : s?.subscriberCount;
    },
};
