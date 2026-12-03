'use strict';
// Pinterest API v5: image Pins. Sign-in and Pin creation read from developers.pinterest.com on
// 2026-11-30; the board list and analytics paths were not on those pages.
const { call, SocialError, basic, tokensFrom } = require('../http');

const API = 'https://api.pinterest.com/v5';
const SCOPES = ['boards:read', 'pins:read', 'pins:write', 'user_accounts:read'];
const grant = async (creds, form) => tokensFrom((await call('Pinterest', 'POST', `${API}/oauth/token`, { headers: { Authorization: basic(creds.client_id, creds.client_secret) }, form })).json);
const day = (d) => d.toISOString().slice(0, 10);

module.exports = {
    id: 'pinterest',
    scopes: SCOPES,
    authorizeUrl({ creds, redirectUri, state }) {
        const u = new URL('https://www.pinterest.com/oauth/');
        u.search = new URLSearchParams({ client_id: creds.client_id, redirect_uri: redirectUri, response_type: 'code', scope: SCOPES.join(','), state }).toString();
        return u.toString();
    },
    exchange: ({ creds, code, redirectUri }) => grant(creds, { grant_type: 'authorization_code', code, redirect_uri: redirectUri }),
    refresh: ({ creds, refreshToken }) => grant(creds, { grant_type: 'refresh_token', refresh_token: refreshToken }),
    // A Pin goes onto a board, so each board is listed as its own destination.
    async accounts({ tokens }) {
        const me = (await call('Pinterest', 'GET', `${API}/user_account`, { token: tokens.accessToken })).json;
        const boards = (await call('Pinterest', 'GET', `${API}/boards`, { token: tokens.accessToken, query: { page_size: 100 } })).json?.items || [];
        return boards.map((b) => ({ externalId: b.id, handle: `${me?.username || 'account'} / ${b.name}` }));
    },
    cannot: (post) => (post.media.length !== 1 || post.media[0].kind !== 'image' ? 'Automatic publishing to Pinterest takes one image.' : null),
    needsPublicMedia: true,
    async publish({ account, token, post, commit }) {
        await commit();
        const r = (await call('Pinterest', 'POST', `${API}/pins`, { token, json: { board_id: account.externalId, title: post.title, description: post.text, media_source: { source_type: 'image_url', url: post.media[0].publicUrl } } })).json;
        if (!r?.id) throw new SocialError('Pinterest did not say what was posted.', { unknown: true });
        return { externalId: r.id, url: `https://www.pinterest.com/pin/${r.id}/` };
    },
    async metrics({ token, externalId }) {
        const end = new Date();
        const r = (await call('Pinterest', 'GET', `${API}/pins/${externalId}/analytics`, { token, query: { start_date: day(new Date(end.getTime() - 30 * 86_400_000)), end_date: day(end), metric_types: 'IMPRESSION,SAVE,PIN_CLICK' } })).json;
        const totals = r?.all?.summary_metrics || {};
        return { views: totals.IMPRESSION, saves: totals.SAVE, clicks: totals.PIN_CLICK };
    },
    followers: async ({ token }) => (await call('Pinterest', 'GET', `${API}/user_account`, { token })).json?.follower_count,
};
