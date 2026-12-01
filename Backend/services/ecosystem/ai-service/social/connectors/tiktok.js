'use strict';
// TikTok Login Kit and Content Posting API. NOT read from TikTok's own pages: developers.tiktok.com
// refused automated reading on 2026-11-30, so paths and fields come from search summaries and
// earlier knowledge. Check every call against the documentation before enabling.
const { call, SocialError, tokensFrom } = require('../http');

const API = 'https://open.tiktokapis.com';
const SCOPES = ['user.info.basic', 'user.info.stats', 'video.publish', 'video.list'];
const PRIVACY = ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'FOLLOWER_OF_CREATOR', 'SELF_ONLY'];
const ONE_CHUNK = 64 * 1024 * 1024;

function unwrap(r) {
    const e = r.json?.error;
    if (e && e.code && e.code !== 'ok') throw new SocialError(`TikTok: ${e.code} ${e.message || ''}`.trim(), { auth: /access_token/.test(e.code), retryable: e.code === 'rate_limit_exceeded' });
    return r.json?.data || {};
}
const grant = async (creds, extra) => {
    const r = (await call('TikTok', 'POST', `${API}/v2/oauth/token/`, { form: { client_key: creds.client_id, client_secret: creds.client_secret, ...extra } })).json;
    if (!r?.access_token) throw new SocialError(`TikTok sign-in failed: ${r?.error_description || r?.error || 'no token'}`, { auth: true });
    return tokensFrom(r);
};

module.exports = {
    id: 'tiktok',
    scopes: SCOPES,
    privacyOptions: PRIVACY,
    authorizeUrl({ creds, redirectUri, state }) {
        const u = new URL('https://www.tiktok.com/v2/auth/authorize/');
        u.search = new URLSearchParams({ client_key: creds.client_id, scope: SCOPES.join(','), redirect_uri: redirectUri, state, response_type: 'code' }).toString();
        return u.toString();
    },
    exchange: ({ creds, code, redirectUri }) => grant(creds, { code, grant_type: 'authorization_code', redirect_uri: redirectUri }),
    refresh: ({ creds, refreshToken }) => grant(creds, { grant_type: 'refresh_token', refresh_token: refreshToken }),
    revoke: ({ creds, token }) => call('TikTok', 'POST', `${API}/v2/oauth/revoke/`, { form: { client_key: creds.client_id, client_secret: creds.client_secret, token } }),
    async accounts({ tokens }) {
        const user = unwrap(await call('TikTok', 'GET', `${API}/v2/user/info/`, { token: tokens.accessToken, query: { fields: 'open_id,display_name' } })).user;
        return user?.open_id ? [{ externalId: user.open_id, handle: user.display_name || user.open_id }] : [];
    },
    cannot(post) {
        if (post.media.length !== 1 || post.media[0].kind !== 'video') return 'Automatic publishing to TikTok takes one video.';
        // TikTok requires the person, not the app, to say who may see each post.
        if (!PRIVACY.includes(post.options.privacy)) return 'Choose who can see this TikTok video.';
        if (post.media[0].bytes > ONE_CHUNK) return 'This video is over 64 MB; publish it by hand.';
        return null;
    },
    async publish({ token, post, readMedia, commit }) {
        const { buffer, contentType } = await readMedia(post.media[0]);
        const allowed = unwrap(await call('TikTok', 'POST', `${API}/v2/post/publish/creator_info/query/`, { token, json: {} })).privacy_level_options || [];
        if (!allowed.includes(post.options.privacy)) throw new SocialError(`This TikTok account does not offer that audience. Offered: ${allowed.join(', ') || 'none'}.`);
        const init = unwrap(await call('TikTok', 'POST', `${API}/v2/post/publish/video/init/`, {
            token, json: { post_info: { title: post.text, privacy_level: post.options.privacy }, source_info: { source: 'FILE_UPLOAD', video_size: buffer.length, chunk_size: buffer.length, total_chunk_count: 1 } },
        }));
        const target = init.upload_url && new URL(init.upload_url);
        if (!target || target.protocol !== 'https:' || !/(^|\.)tiktokapis\.com$/.test(target.hostname)) throw new SocialError('TikTok did not give a usable upload address.', { retryable: true });
        await commit();
        await call('TikTok', 'PUT', init.upload_url, { headers: { 'Content-Type': contentType, 'Content-Range': `bytes 0-${buffer.length - 1}/${buffer.length}` }, body: buffer, timeoutMs: 15 * 60_000 });
        return { pending: { publishId: init.publish_id }, checkAfterSec: 30 };
    },
    async check({ token, state }) {
        const d = unwrap(await call('TikTok', 'POST', `${API}/v2/post/publish/status/fetch/`, { token, json: { publish_id: state.publishId } }));
        if (d.status === 'FAILED') throw new SocialError(`TikTok could not publish the video: ${d.fail_reason || 'no reason given'}.`);
        if (d.status !== 'PUBLISH_COMPLETE') return { pending: state, checkAfterSec: 60 };
        const id = (d.publicaly_available_post_id || [])[0];
        return { published: { externalId: id ? String(id) : null, url: null } };
    },
    async metrics({ token, externalId }) {
        const v = unwrap(await call('TikTok', 'POST', `${API}/v2/video/query/`, { token, query: { fields: 'view_count,like_count,comment_count,share_count' }, json: { filters: { video_ids: [externalId] } } })).videos?.[0] || {};
        return { views: v.view_count, likes: v.like_count, comments: v.comment_count, shares: v.share_count };
    },
    followers: async ({ token }) => unwrap(await call('TikTok', 'GET', `${API}/v2/user/info/`, { token, query: { fields: 'follower_count' } })).user?.follower_count,
};
