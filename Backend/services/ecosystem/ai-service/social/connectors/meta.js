'use strict';
// Facebook Pages and Instagram professional accounts, both through Meta's Graph API. Read from
// developers.facebook.com on 2026-11-30 (login, page posts, Instagram publishing and insights).
// Page video upload and the page's own counters were not on the pages read; confirm on first use.
const { call, SocialError, expiry } = require('../http');

const VERSION = 'v27.0';
const graph = (path) => `https://graph.facebook.com/${VERSION}${path}`;
const g = (method, path, opts) => call('Meta', method, graph(path), opts);

const authorizeUrl = (scopes) => ({ creds, redirectUri, state }) => {
    const u = new URL(`https://www.facebook.com/${VERSION}/dialog/oauth`);
    u.search = new URLSearchParams({ client_id: creds.client_id, redirect_uri: redirectUri, state, response_type: 'code', scope: scopes.join(',') }).toString();
    return u.toString();
};

async function exchange({ creds, code, redirectUri }) {
    const short = (await g('GET', '/oauth/access_token', { query: { client_id: creds.client_id, client_secret: creds.client_secret, redirect_uri: redirectUri, code } })).json;
    const long = (await g('GET', '/oauth/access_token', { query: { grant_type: 'fb_exchange_token', client_id: creds.client_id, client_secret: creds.client_secret, fb_exchange_token: short.access_token } })).json;
    return { accessToken: long.access_token, refreshToken: null, expiresAt: expiry(long.expires_in), refreshExpiresAt: null, scopes: null };
}

async function pages(token) {
    const r = (await g('GET', '/me/accounts', { token, query: { fields: 'id,name,access_token,instagram_business_account{id,username}', limit: 100 } })).json;
    return r?.data || [];
}

const facebookScopes = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'publish_video'];
const instagramScopes = ['pages_show_list', 'pages_read_engagement', 'instagram_basic', 'instagram_content_publish', 'instagram_manage_insights'];

const facebook = {
    id: 'facebook',
    scopes: facebookScopes,
    authorizeUrl: authorizeUrl(facebookScopes),
    exchange,
    // Each Page the person allowed becomes one account, with that Page's own token.
    accounts: async ({ tokens }) => (await pages(tokens.accessToken)).map((p) => ({ externalId: p.id, handle: p.name, accessToken: p.access_token })),
    cannot: (post) => (post.media.length > 1 ? 'Automatic publishing to a Facebook Page takes one file at most.' : null),
    needsPublicMedia: true,
    async publish({ account, token, post, commit }) {
        const [media] = post.media;
        await commit();
        const r = !media ? (await g('POST', `/${account.externalId}/feed`, { token, form: { message: post.text } })).json
            : media.kind === 'image' ? (await g('POST', `/${account.externalId}/photos`, { token, form: { url: media.publicUrl, caption: post.text } })).json
                : (await g('POST', `/${account.externalId}/videos`, { token, form: { file_url: media.publicUrl, description: post.text } })).json;
        const id = r?.post_id || r?.id;
        if (!id) throw new SocialError('Meta did not say what was posted.', { unknown: true });
        return { externalId: id, url: `https://www.facebook.com/${id}` };
    },
    async metrics({ token, externalId }) {
        const r = (await g('GET', `/${externalId}`, { token, query: { fields: 'shares,likes.summary(true).limit(0),comments.summary(true).limit(0)' } })).json;
        return { likes: r?.likes?.summary?.total_count, comments: r?.comments?.summary?.total_count, shares: r?.shares?.count };
    },
    followers: async ({ token, account }) => (await g('GET', `/${account.externalId}`, { token, query: { fields: 'followers_count' } })).json?.followers_count,
};

const instagram = {
    id: 'instagram',
    scopes: instagramScopes,
    authorizeUrl: authorizeUrl(instagramScopes),
    exchange,
    accounts: async ({ tokens }) => (await pages(tokens.accessToken)).filter((p) => p.instagram_business_account)
        .map((p) => ({ externalId: p.instagram_business_account.id, handle: p.instagram_business_account.username || p.name, accessToken: p.access_token })),
    cannot: (post) => (post.media.length !== 1 ? 'Automatic publishing to Instagram takes exactly one image or video.' : null),
    needsPublicMedia: true,
    // Instagram prepares the file first; check() publishes it once it is ready.
    async publish({ account, token, post }) {
        const [media] = post.media;
        const form = media.kind === 'image' ? { image_url: media.publicUrl, caption: post.text } : { media_type: 'REELS', video_url: media.publicUrl, caption: post.text };
        const r = (await g('POST', `/${account.externalId}/media`, { token, form })).json;
        if (!r?.id) throw new SocialError('Instagram did not accept the file.');
        return { pending: { containerId: r.id }, checkAfterSec: media.kind === 'image' ? 5 : 60 };
    },
    async check({ account, token, state, commit }) {
        const status = (await g('GET', `/${state.containerId}`, { token, query: { fields: 'status_code' } })).json?.status_code;
        if (status === 'IN_PROGRESS') return { pending: state, checkAfterSec: 60 };
        if (status !== 'FINISHED') throw new SocialError(`Instagram could not prepare the file (${status || 'unknown'}).`);
        await commit();
        const r = (await g('POST', `/${account.externalId}/media_publish`, { token, form: { creation_id: state.containerId } })).json;
        if (!r?.id) throw new SocialError('Instagram did not say what was posted.', { unknown: true });
        // The link is a nicety; failing to read it must not make a published post look failed.
        const url = await g('GET', `/${r.id}`, { token, query: { fields: 'permalink' } }).then((x) => x.json?.permalink || null, () => null);
        return { published: { externalId: r.id, url } };
    },
    async metrics({ token, externalId }) {
        const r = (await g('GET', `/${externalId}/insights`, { token, query: { metric: 'views,reach,likes,comments,shares,saved' } })).json;
        const by = Object.fromEntries((r?.data || []).map((m) => [m.name, m.values?.[0]?.value ?? m.total_value?.value]));
        return { views: by.views, reach: by.reach, likes: by.likes, comments: by.comments, shares: by.shares, saves: by.saved };
    },
    followers: async ({ token, account }) => (await g('GET', `/${account.externalId}`, { token, query: { fields: 'followers_count' } })).json?.followers_count,
};

module.exports = { facebook, instagram };
