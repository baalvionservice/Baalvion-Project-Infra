'use strict';
// LinkedIn member posts (text, or text with one image). Sign-in and the Posts API read from
// learn.microsoft.com on 2026-11-30. Reading a member post's figures needs a restricted
// permission, so none are collected.
const config = require('../../config/appConfig');
const { call, SocialError, tokensFrom } = require('../http');

const SCOPES = ['openid', 'profile', 'w_member_social'];
const API = 'https://api.linkedin.com';
const versioned = () => ({ 'Linkedin-Version': config.social.linkedinVersion, 'X-Restli-Protocol-Version': '2.0.0' });
// LinkedIn's "little text" format treats these as markup; a bare one would cut the post short.
const escapeText = (t) => t.replace(/[\\|{}@[\]()<>*_~]/g, '\\$&');

module.exports = {
    id: 'linkedin',
    scopes: SCOPES,
    escapeText,
    authorizeUrl({ creds, redirectUri, state }) {
        const u = new URL('https://www.linkedin.com/oauth/v2/authorization');
        u.search = new URLSearchParams({ response_type: 'code', client_id: creds.client_id, redirect_uri: redirectUri, state, scope: SCOPES.join(' ') }).toString();
        return u.toString();
    },
    // Access tokens last 60 days; refresh tokens are for approved partners only, so the person reconnects.
    exchange: async ({ creds, code, redirectUri }) => tokensFrom((await call('LinkedIn', 'POST', 'https://www.linkedin.com/oauth/v2/accessToken', { form: { grant_type: 'authorization_code', code, client_id: creds.client_id, client_secret: creds.client_secret, redirect_uri: redirectUri } })).json),
    async accounts({ tokens }) {
        const me = (await call('LinkedIn', 'GET', `${API}/v2/userinfo`, { token: tokens.accessToken })).json;
        return me?.sub ? [{ externalId: me.sub, handle: me.name || me.sub }] : [];
    },
    cannot: (post) => (post.media.length > 1 || (post.media[0] && post.media[0].kind !== 'image') ? 'Automatic publishing to LinkedIn takes text and at most one image.' : null),
    async publish({ account, token, post, readMedia, commit }) {
        const author = `urn:li:person:${account.externalId}`;
        let content;
        if (post.media[0]) {
            const init = (await call('LinkedIn', 'POST', `${API}/rest/images`, { token, headers: versioned(), query: { action: 'initializeUpload' }, json: { initializeUploadRequest: { owner: author } } })).json?.value;
            const upload = init?.uploadUrl && new URL(init.uploadUrl);
            if (!upload || upload.protocol !== 'https:' || !/(^|\.)linkedin\.com$/.test(upload.hostname)) throw new SocialError('LinkedIn did not give a usable upload address.', { retryable: true });
            const { buffer, contentType } = await readMedia(post.media[0]);
            await call('LinkedIn', 'PUT', init.uploadUrl, { token, headers: { 'Content-Type': contentType }, body: buffer });
            content = { media: { id: init.image } };
        }
        await commit();
        const r = await call('LinkedIn', 'POST', `${API}/rest/posts`, {
            token, headers: versioned(),
            json: { author, commentary: escapeText(post.text), visibility: 'PUBLIC', distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] }, ...(content ? { content } : {}), lifecycleState: 'PUBLISHED', isReshareDisabledByAuthor: false },
        });
        const id = r.headers.get('x-restli-id');
        if (!id) throw new SocialError('LinkedIn did not say what was posted.', { unknown: true });
        return { externalId: id, url: `https://www.linkedin.com/feed/update/${id}` };
    },
};
