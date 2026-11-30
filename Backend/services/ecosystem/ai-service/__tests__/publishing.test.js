'use strict';
// Connecting accounts, publishing and reading figures, against stand-ins that answer in the shapes
// the platforms document. No platform has been called.
const { token } = require('./auth');

process.env.RATE_LIMIT_IP_PER_MIN = '100000';
process.env.RATE_LIMIT_UPLOAD_PER_MIN = '1000';
// Platforms that fetch files themselves need a public https address for them.
process.env.PUBLIC_URL = 'https://media.example.test';

const request = require('supertest');
const { db, resetSchema } = require('./helpers');
const app = require('../index');
const posts = require('../service/posts');
const publisher = require('../service/publisher');
const analytics = require('../service/analytics');
const linkedin = require('../social/connectors/linkedin');

const ADMIN = token('pub-admin', { businesses: { ai: 'admin' } });
const OWNER = token('pub-owner');
const EDITOR = token('pub-editor');
const STRANGER = token('pub-stranger');
const PLATFORMS = ['instagram', 'facebook', 'youtube', 'tiktok', 'linkedin', 'x', 'pinterest'];

const as = (t) => ({
    get: (url) => request(app).get(`/v1${url}`).set('Authorization', t),
    post: (url, body) => request(app).post(`/v1${url}`).set('Authorization', t).send(body),
    put: (url, body) => request(app).put(`/v1${url}`).set('Authorization', t).send(body),
    patch: (url, body) => request(app).patch(`/v1${url}`).set('Authorization', t).send(body),
    delete: (url) => request(app).delete(`/v1${url}`).set('Authorization', t),
});

// ---- stand-ins -------------------------------------------------------------------------------

const json = (status, body, headers = {}) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const sent = [];
let override = () => null;

function stand(url, call) {
    const p = url.pathname;
    switch (url.hostname) {
        case 'graph.facebook.com':
            if (p.endsWith('/oauth/access_token')) return json(200, { access_token: url.searchParams.get('grant_type') ? 'meta-long' : 'meta-short', expires_in: 5_000_000 });
            if (p.endsWith('/me/accounts')) return json(200, { data: [{ id: 'page1', name: 'Hill Roast Page', access_token: 'page-token', instagram_business_account: { id: 'ig1', username: 'hillroast' } }] });
            if (p.endsWith('/page1/photos')) return json(200, { id: 'photo1', post_id: 'page1_55' });
            if (p.endsWith('/page1/feed')) return json(200, { id: 'page1_56' });
            if (p.endsWith('/ig1/media')) return json(200, { id: 'container1' });
            if (p.endsWith('/container1')) return json(200, { status_code: 'FINISHED' });
            if (p.endsWith('/ig1/media_publish')) return json(200, { id: 'igpost1' });
            if (p.endsWith('/igpost1')) return json(200, { permalink: 'https://www.instagram.com/p/abc/' });
            if (p.endsWith('/igpost1/insights')) return json(200, { data: [{ name: 'views', values: [{ value: 120 }] }, { name: 'likes', values: [{ value: 9 }] }] });
            if (p.endsWith('/page1_55')) return json(200, { likes: { summary: { total_count: 4 } }, comments: { summary: { total_count: 1 } } });
            return json(200, { followers_count: 250 });
        case 'oauth2.googleapis.com':
            return json(200, p === '/revoke' ? {} : { access_token: 'g-access', refresh_token: 'g-refresh', expires_in: 3600, scope: 's' });
        case 'www.googleapis.com':
            if (p === '/youtube/v3/channels') return json(200, { items: [{ id: 'chan1', snippet: { title: 'Hill Roast TV' }, statistics: { subscriberCount: '31' } }] });
            if (p === '/youtube/v3/videos') return json(200, { items: [{ statistics: { viewCount: '77', likeCount: '5', commentCount: '2' } }] });
            if (p === '/upload/youtube/v3/videos' && call.method === 'POST') return json(200, {}, { location: 'https://www.googleapis.com/upload/session/1' });
            if (p === '/upload/session/1') return json(201, { id: 'yt123' });
            return json(404, {});
        case 'open.tiktokapis.com':
            if (p === '/v2/oauth/token/') return json(200, { access_token: 'tt-access', refresh_token: 'tt-refresh', expires_in: 86400 });
            if (p === '/v2/user/info/') return json(200, { data: { user: { open_id: 'tt1', display_name: 'roaster', follower_count: 12 } }, error: { code: 'ok' } });
            if (p.includes('creator_info')) return json(200, { data: { privacy_level_options: ['PUBLIC_TO_EVERYONE', 'SELF_ONLY'] }, error: { code: 'ok' } });
            if (p === '/v2/post/publish/video/init/') return json(200, { data: { publish_id: 'pub1', upload_url: 'https://open-upload.tiktokapis.com/up/1' }, error: { code: 'ok' } });
            if (p === '/v2/post/publish/status/fetch/') return json(200, { data: { status: 'PUBLISH_COMPLETE', publicaly_available_post_id: [7001] }, error: { code: 'ok' } });
            if (p === '/v2/video/query/') return json(200, { data: { videos: [{ view_count: 40, like_count: 3 }] }, error: { code: 'ok' } });
            return json(200, { error: { code: 'ok' } });
        case 'open-upload.tiktokapis.com':
            return json(201, null);
        case 'www.linkedin.com':
            return json(200, { access_token: 'li-access', expires_in: 5184000 });
        case 'api.linkedin.com':
            if (p === '/v2/userinfo') return json(200, { sub: 'li1', name: 'Asha Rao' });
            if (p === '/rest/images') return json(200, { value: { uploadUrl: 'https://www.linkedin.com/dms-uploads/1', image: 'urn:li:image:1' } });
            if (p === '/rest/posts') return json(201, null, { 'x-restli-id': 'urn:li:share:99' });
            return json(404, {});
        case 'api.x.com':
            if (p === '/2/oauth2/token') return json(200, { access_token: `x-access-${sent.length}`, refresh_token: `x-refresh-${sent.length}`, expires_in: 7200 });
            if (p === '/2/users/me') return json(200, { data: { id: 'x1', username: 'hillroast', public_metrics: { followers_count: 88 } } });
            if (p === '/2/media/upload/initialize') return json(200, { data: { id: 'm1' } });
            if (p === '/2/media/upload/m1/append') return json(200, {});
            if (p === '/2/media/upload/m1/finalize') return json(200, { data: { id: 'm1', processing_info: JSON.parse(call.videoUpload ? '{"state":"pending","check_after_secs":1}' : 'null') } });
            if (p === '/2/media/upload') return json(200, { data: { processing_info: { state: 'succeeded' } } });
            if (p === '/2/tweets' && call.method === 'POST') return json(201, { data: { id: '123456', text: 'x' } });
            if (p === '/2/tweets/123456') return json(200, { data: { public_metrics: { impression_count: 300, like_count: 11, reply_count: 2, retweet_count: 3, quote_count: 1 } } });
            return json(200, {});
        case 'api.pinterest.com':
            if (p === '/v5/oauth/token') return json(200, { access_token: 'pin-access', refresh_token: 'pin-refresh', expires_in: 2592000 });
            if (p === '/v5/user_account') return json(200, { username: 'hillroast', follower_count: 5 });
            if (p === '/v5/boards') return json(200, { items: [{ id: 'board1', name: 'Coffee' }] });
            if (p === '/v5/pins') return json(201, { id: 'pin1' });
            if (p.endsWith('/analytics')) return json(200, { all: { summary_metrics: { IMPRESSION: 60, SAVE: 2 } } });
            return json(404, {});
        default:
            return null;
    }
}

const HOSTS = ['graph.facebook.com', 'oauth2.googleapis.com', 'www.googleapis.com', 'open.tiktokapis.com', 'open-upload.tiktokapis.com', 'www.linkedin.com', 'api.linkedin.com', 'api.x.com', 'api.pinterest.com'];
const realFetch = global.fetch;
let videoToX = false;

async function fake(input, init = {}) {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    if (!HOSTS.includes(url.hostname)) return realFetch(input, init);
    const call = { host: url.hostname, path: url.pathname, query: Object.fromEntries(url.searchParams), method: init.method || 'GET', headers: init.headers || {}, videoUpload: videoToX };
    if (typeof init.body === 'string') call.body = init.body.startsWith('{') ? JSON.parse(init.body) : Object.fromEntries(new URLSearchParams(init.body));
    else if (init.body instanceof FormData) call.form = [...init.body.keys()];
    else if (init.body) call.bytes = init.body.length;
    sent.push(call);
    const custom = await override(call);
    return custom || stand(url, call);
}

// ---- setup -----------------------------------------------------------------------------------

let ws;
let image;
let video;
const profile = {};

const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), Buffer.from('IHDR'), Buffer.from([0, 0, 2, 0, 0, 0, 2, 0, 8, 2, 0, 0, 0]), Buffer.alloc(64)]);
const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(100, 1)]);

const upload = async (bytes) => (await request(app).post(`/v1/workspaces/${ws}/files`).set('Authorization', OWNER).set('Content-Type', 'application/octet-stream').send(bytes).expect(201)).body.data;

const openPlatform = async (platform) => {
    await as(ADMIN).put(`/admin/social/${platform}/credential`, { name: 'client_id', value: `${platform}-client-id` }).expect(200);
    await as(ADMIN).put(`/admin/social/${platform}/credential`, { name: 'client_secret', value: `${platform}-client-secret` }).expect(200);
    await as(ADMIN).patch(`/admin/social/${platform}`, { enabled: true, approvalNote: 'test fixture approval' }).expect(200);
};

async function connect(platform, who = OWNER) {
    const { url } = (await as(who).post(`/workspaces/${ws}/social/${platform}/connect`, {}).expect(200)).body.data;
    const state = new URL(url).searchParams.get('state');
    const result = (await as(who).post('/social/callback', { state, code: 'auth-code' }).expect(200)).body.data;
    return { url: new URL(url), state, result };
}

// Schedules a post for now and lets the worker work until nothing is left to send.
async function publish(body) {
    const post = (await as(OWNER).post(`/workspaces/${ws}/posts`, { title: 'Launch', body: 'We are live', ...body }).expect(201)).body.data;
    await as(OWNER).post(`/workspaces/${ws}/posts/${post.id}/schedule`, { at: new Date(Date.now() + 2000).toISOString() }).expect(200);
    await db.query('UPDATE posts SET scheduled_at = now() WHERE id = $1', [post.id]);
    await posts.releaseDue();
    await drain();
    return read(post.id);
}
async function drain() {
    for (let i = 0; i < 6; i += 1) {
        await db.query("UPDATE post_targets SET next_attempt_at = now() WHERE status = 'publishing'");
        if (!(await publisher.runOnce(20))) return;
    }
}
const read = async (id) => (await as(OWNER).get(`/workspaces/${ws}/posts/${id}`).expect(200)).body.data;
const on = (platform, extra = {}) => ({ platform, profileId: profile[platform], ...extra });

beforeAll(async () => {
    await resetSchema();
    global.fetch = fake;
    await as(ADMIN).get('/me').expect(200);
    ws = (await as(OWNER).post('/workspaces', { name: 'Roasters' }).expect(201)).body.data.id;
    const invite = (await as(OWNER).post(`/workspaces/${ws}/invites`, { role: 'editor' }).expect(201)).body.data;
    await as(EDITOR).post('/workspaces/invites/accept', { token: invite.token }).expect(200);
    image = await upload(png);
    video = await upload(mp4);
});
afterAll(async () => { global.fetch = realFetch; await db.pool.end(); });
beforeEach(() => { sent.length = 0; override = () => null; videoToX = false; });

// ---- opening a platform ----------------------------------------------------------------------

describe('a platform starts switched off', () => {
    test('customers cannot connect, and the console refuses to open it without keys and an approval', async () => {
        const r = await as(OWNER).post(`/workspaces/${ws}/social/linkedin/connect`, {}).expect(503);
        expect(r.body.error.code).toBe('PLATFORM_NOT_AVAILABLE');
        await as(ADMIN).patch('/admin/social/linkedin', { enabled: true, approvalNote: 'ref' }).expect(400);
        await as(ADMIN).put('/admin/social/linkedin/credential', { name: 'client_id', value: 'abcd1234' }).expect(200);
        await as(ADMIN).put('/admin/social/linkedin/credential', { name: 'client_secret', value: 'very-secret-value' }).expect(200);
        await as(ADMIN).patch('/admin/social/linkedin', { enabled: true }).expect(400);
        const list = (await as(ADMIN).get('/admin/social').expect(200)).body.data;
        const li = list.find((p) => p.platform === 'linkedin');
        expect(li).toMatchObject({ enabled: false, configured: true, redirectUri: 'http://localhost:3113/dashboard/social/callback' });
        expect(JSON.stringify(list)).not.toContain('very-secret-value');
        await as(OWNER).get('/admin/social').expect(403);
    });

    test('every platform can be opened and connected; tokens are stored encrypted and never returned', async () => {
        for (const platform of PLATFORMS) {
            await openPlatform(platform);
            const { url, result } = await connect(platform);
            expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:3113/dashboard/social/callback');
            expect(url.protocol).toBe('https:');
            expect(result.accounts.length).toBeGreaterThan(0);
            profile[platform] = result.accounts[0].profileId;
        }
        const accounts = (await as(OWNER).get(`/workspaces/${ws}/social-accounts`).expect(200)).body.data;
        expect(accounts.filter((a) => a.connected)).toHaveLength(PLATFORMS.length);
        expect(JSON.stringify(accounts)).not.toMatch(/-access|page-token|refresh/);
        const { rows } = await db.query('SELECT access_ciphertext, refresh_ciphertext FROM social_connections');
        expect(JSON.stringify(rows)).not.toMatch(/meta-long|page-token|g-access|g-refresh|li-access|pin-access/);
        const listed = (await as(OWNER).get(`/workspaces/${ws}/platforms`).expect(200)).body.data;
        expect(listed.every((p) => p.connectable)).toBe(true);
    });

    test('a sign-in link works once, only for the person who started it, and only for an owner or admin', async () => {
        const { url } = (await as(OWNER).post(`/workspaces/${ws}/social/x/connect`, {}).expect(200)).body.data;
        const q = new URL(url).searchParams;
        expect(q.get('code_challenge_method')).toBe('S256');
        const state = q.get('state');
        await as(STRANGER).post('/social/callback', { state, code: 'c' }).expect(400);
        await as(OWNER).post('/social/callback', { state, code: 'c' }).expect(200);
        await as(OWNER).post('/social/callback', { state, code: 'c' }).expect(400);
        // The challenge sent to the platform matches the verifier sent back with the code.
        const exchange = sent.find((s) => s.path === '/2/oauth2/token');
        expect(require('node:crypto').createHash('sha256').update(exchange.body.code_verifier).digest('base64url')).toBe(q.get('code_challenge'));
        await as(EDITOR).post(`/workspaces/${ws}/social/x/connect`, {}).expect(403);
        await as(STRANGER).post(`/workspaces/${ws}/social/x/connect`, {}).expect(404);
    });
});

// ---- publishing ------------------------------------------------------------------------------

describe('publishing', () => {
    test.each([
        ['linkedin', () => ({}), 'urn:li:share:99'],
        ['facebook', () => ({ mediaIds: [image.id] }), 'page1_55'],
        ['instagram', () => ({ mediaIds: [image.id] }), 'igpost1'],
        ['pinterest', () => ({ mediaIds: [image.id] }), 'pin1'],
        ['youtube', () => ({ mediaIds: [video.id] }), 'yt123'],
        ['x', () => ({ mediaIds: [image.id] }), '123456'],
    ])('%s: sends once and records where it went', async (platform, extra, externalId) => {
        const post = await publish({ ...extra(), targets: [on(platform)] });
        expect(post.targets[0]).toMatchObject({ status: 'published', error: null });
        expect(post.status).toBe('published');
        const { rows: [t] } = await db.query('SELECT external_id FROM post_targets WHERE id = $1', [post.targets[0].id]);
        expect(t.external_id).toBe(externalId);
    });

    test('tiktok needs the person to choose who can see it', async () => {
        const post = await publish({ mediaIds: [video.id], targets: [on('tiktok')] });
        expect(post.targets[0]).toMatchObject({ status: 'due', note: expect.stringContaining('who can see') });
        expect(sent.some((s) => s.path.includes('publish'))).toBe(false);
        const chosen = await publish({ mediaIds: [video.id], targets: [on('tiktok', { options: { privacy: 'SELF_ONLY' } })] });
        expect(chosen.targets[0].status).toBe('published');
        expect(sent.find((s) => s.path === '/v2/post/publish/video/init/').body.post_info.privacy_level).toBe('SELF_ONLY');
    });

    test('a video X is still processing is posted when it is ready, once', async () => {
        videoToX = true;
        const post = await publish({ mediaIds: [video.id], targets: [on('x')] });
        expect(post.targets[0].status).toBe('published');
        expect(sent.filter((s) => s.path === '/2/tweets' && s.method === 'POST')).toHaveLength(1);
    });

    test('LinkedIn markup characters are escaped so the text is not cut short', async () => {
        expect(linkedin.escapeText('50% off (today) [x] #sale')).toBe('50% off \\(today\\) \\[x\\] #sale');
        await publish({ body: 'Buy (now)', targets: [on('linkedin')] });
        expect(sent.find((s) => s.path === '/rest/posts').body.commentary).toBe('Buy \\(now\\)');
    });

    test('a platform without a connected account is handed to the person', async () => {
        const post = await publish({ targets: [{ platform: 'linkedin' }] });
        expect(post.targets[0].status).toBe('due');
        expect(sent).toHaveLength(0);
    });

    test('busy: tried again later and published once', async () => {
        let first = true;
        override = (c) => (c.path === '/rest/posts' && first ? ((first = false), json(429, { message: 'slow down' })) : null);
        const post = await publish({ targets: [on('linkedin')] });
        expect(post.targets[0].status).toBe('published');
        expect(sent.filter((s) => s.path === '/rest/posts')).toHaveLength(2);
    });

    test('no confirmation after sending: never sent again until the person asks', async () => {
        override = (c) => (c.path === '/rest/posts' ? json(500, { message: 'oops' }) : null);
        const post = await publish({ targets: [on('linkedin')] });
        expect(post.targets[0]).toMatchObject({ status: 'failed', error: expect.stringContaining('may already be there') });
        expect(post.status).toBe('failed');
        expect(sent.filter((s) => s.path === '/rest/posts')).toHaveLength(1);
        override = () => null;
        await as(OWNER).post(`/workspaces/${ws}/posts/${post.id}/targets/${post.targets[0].id}/retry`, {}).expect(200);
        await drain();
        expect((await read(post.id)).targets[0].status).toBe('published');
    });

    test('a worker that died after sending does not send it twice', async () => {
        const post = (await as(OWNER).post(`/workspaces/${ws}/posts`, { title: 'x', body: 'y', targets: [on('linkedin')] }).expect(201)).body.data;
        await db.query("UPDATE posts SET status = 'due' WHERE id = $1", [post.id]);
        await db.query("UPDATE post_targets SET status = 'publishing', committed_at = now(), next_attempt_at = now() WHERE post_id = $1", [post.id]);
        await publisher.runOnce();
        expect(sent).toHaveLength(0);
        expect((await read(post.id)).targets[0]).toMatchObject({ status: 'failed', error: expect.stringContaining('may already be there') });
    });

    test('a post being sent cannot be edited, deleted or marked by hand', async () => {
        const post = (await as(OWNER).post(`/workspaces/${ws}/posts`, { title: 'x', body: 'y', targets: [on('linkedin')] }).expect(201)).body.data;
        await db.query("UPDATE post_targets SET status = 'publishing', next_attempt_at = now() + interval '1 hour' WHERE post_id = $1", [post.id]);
        await as(OWNER).patch(`/workspaces/${ws}/posts/${post.id}`, { body: 'changed' }).expect(409);
        await as(OWNER).delete(`/workspaces/${ws}/posts/${post.id}`).expect(409);
        await as(OWNER).post(`/workspaces/${ws}/posts/${post.id}/targets/${post.targets[0].id}/outcome`, { outcome: 'published' }).expect(409);
        await db.query("UPDATE post_targets SET status = 'pending' WHERE post_id = $1", [post.id]);
    });

    test('an expiring token is renewed first, and the new refresh token kept', async () => {
        await db.query("UPDATE social_connections SET expires_at = now() + interval '1 minute' WHERE platform = 'x'");
        const before = (await db.query("SELECT refresh_ciphertext FROM social_connections WHERE platform = 'x'")).rows[0].refresh_ciphertext;
        const post = await publish({ targets: [on('x')] });
        expect(post.targets[0].status).toBe('published');
        expect(sent.find((s) => s.path === '/2/oauth2/token').body.grant_type).toBe('refresh_token');
        const after = (await db.query("SELECT refresh_ciphertext, expires_at FROM social_connections WHERE platform = 'x'")).rows[0];
        expect(after.refresh_ciphertext).not.toBe(before);
        expect(new Date(after.expires_at).getTime()).toBeGreaterThan(Date.now() + 60 * 60_000);
    });

    test('a switched-off platform falls back to publishing by hand', async () => {
        await as(ADMIN).patch('/admin/social/pinterest', { enabled: false }).expect(200);
        const post = await publish({ mediaIds: [image.id], targets: [on('pinterest')] });
        expect(post.targets[0].status).toBe('due');
        expect(sent.some((s) => s.host === 'api.pinterest.com')).toBe(false);
        await openPlatform('pinterest');
    });

    test('closing a platform stops customers even while staff testing is on', async () => {
        await as(ADMIN).patch('/admin/social/linkedin', { enabled: false, allowTesting: true }).expect(200);
        const post = await publish({ targets: [on('linkedin')] });
        expect(post.targets[0].status).toBe('due');
        expect(sent.some((s) => s.host === 'api.linkedin.com')).toBe(false);
        await as(ADMIN).patch('/admin/social/linkedin', { enabled: true, allowTesting: false, approvalNote: 'test fixture approval' }).expect(200);
    });

    test('a connection staff made to test a closed platform works while testing is on', async () => {
        await as(ADMIN).patch('/admin/social/linkedin', { enabled: false, allowTesting: true }).expect(200);
        await db.query("UPDATE social_connections SET testing = true WHERE platform = 'linkedin'");
        expect((await publish({ targets: [on('linkedin')] })).targets[0].status).toBe('published');
        await db.query("UPDATE social_connections SET testing = false WHERE platform = 'linkedin'");
        await as(ADMIN).patch('/admin/social/linkedin', { enabled: true, allowTesting: false, approvalNote: 'test fixture approval' }).expect(200);
    });
});

// ---- figures ---------------------------------------------------------------------------------

describe('figures', () => {
    test('stored as the platform gave them, with nothing filled in', async () => {
        const done = await analytics.collect(100);
        expect(done.errors).toBe(0);
        const report = (await as(OWNER).get(`/workspaces/${ws}/analytics`).expect(200)).body.data;
        const x = report.posts.find((p) => p.platform === 'x');
        expect(x).toMatchObject({ views: 300, likes: 11, comments: 2, shares: 4, reach: null, clicks: null });
        expect(report.posts.find((p) => p.platform === 'linkedin')).toMatchObject({ views: null, likes: null, fetchedAt: null });
        expect(report.provides.linkedin).toEqual({ posts: false, followers: false });
        expect(report.accounts.find((a) => a.platform === 'x')).toMatchObject({ followers: 88, change: null });
        expect(report.accounts.find((a) => a.platform === 'linkedin').followers).toBeNull();
        await as(STRANGER).get(`/workspaces/${ws}/analytics`).expect(404);
    });
});

// ---- ending a connection ---------------------------------------------------------------------

describe('disconnecting', () => {
    test('a rejected token asks for a reconnect', async () => {
        override = (c) => (c.path === '/rest/posts' ? json(401, { message: 'expired' }) : null);
        const post = await publish({ targets: [on('linkedin')] });
        expect(post.targets[0]).toMatchObject({ status: 'failed', error: expect.stringContaining('Reconnect') });
        const accounts = (await as(OWNER).get(`/workspaces/${ws}/social-accounts`).expect(200)).body.data;
        expect(accounts.find((a) => a.platform === 'linkedin')).toMatchObject({ connected: false, connection: 'needs_reconnect' });
    });

    test('disconnect removes the tokens and tells the platform where it can', async () => {
        await as(OWNER).delete(`/workspaces/${ws}/social-accounts/${profile.youtube}`).expect(409);
        await as(EDITOR).post(`/workspaces/${ws}/social-accounts/${profile.youtube}/disconnect`, {}).expect(403);
        await as(OWNER).post(`/workspaces/${ws}/social-accounts/${profile.youtube}/disconnect`, {}).expect(200);
        expect(sent.some((s) => s.host === 'oauth2.googleapis.com' && s.path === '/revoke')).toBe(true);
        expect((await db.query("SELECT 1 FROM social_connections WHERE platform = 'youtube'")).rows).toHaveLength(0);
        await as(OWNER).delete(`/workspaces/${ws}/social-accounts/${profile.youtube}`).expect(200);
    });

    test('the console shows what happened', async () => {
        const ops = (await as(ADMIN).get('/admin/social/operations').expect(200)).body.data;
        expect(ops.events.map((e) => e.outcome)).toEqual(expect.arrayContaining(['published', 'failed', 'retry', 'processing', 'manual']));
    });

    test('deleting the team removes every stored token', async () => {
        await as(OWNER).delete(`/workspaces/${ws}`).expect(200);
        expect((await db.query('SELECT 1 FROM social_connections')).rows).toHaveLength(0);
    });
});
