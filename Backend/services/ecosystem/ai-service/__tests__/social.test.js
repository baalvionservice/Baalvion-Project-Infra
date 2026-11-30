'use strict';
const { token } = require('./auth');

process.env.RATE_LIMIT_IP_PER_MIN = '100000';
process.env.RATE_LIMIT_UPLOAD_PER_MIN = '1000';
process.env.RATE_LIMIT_COUPON_PER_MIN = '1000';

const request = require('supertest');
const { db, resetSchema } = require('./helpers');
const app = require('../index');
const posts = require('../service/posts');
const platforms = require('../social/platforms');
const { upcomingSlots, zonedToUtc } = require('../social/schedule');

const as = (t) => ({
    get: (url) => request(app).get(url).set('Authorization', t),
    post: (url, body) => request(app).post(url).set('Authorization', t).send(body),
    put: (url, body) => request(app).put(url).set('Authorization', t).send(body),
    patch: (url, body) => request(app).patch(url).set('Authorization', t).send(body),
    delete: (url) => request(app).delete(url).set('Authorization', t),
});
const png = (salt) => {
    const b = Buffer.alloc(97);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
    b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(512, 16); b.writeUInt32BE(512, 20); b[96] = salt;
    return b;
};
const mp4 = () => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(100, 1)]);

const ALICE = token('social-alice');
const BOB = token('social-bob');
const W = '/v1/workspaces/personal';
let aliceWs;
let image;
let video;

const upload = (t, body, ws = W) => request(app).post(`${ws}/files`).set('Authorization', t).set('Content-Type', 'application/octet-stream').send(body).expect(201);
const draft = (extra = {}) => as(ALICE).post(`${W}/posts`, { title: 'Launch', body: 'We are live', targets: [{ platform: 'linkedin' }], ...extra });
const later = (ms = 3_600_000) => new Date(Date.now() + ms).toISOString();

beforeAll(async () => {
    await resetSchema();
    aliceWs = (await as(ALICE).get(W).expect(200)).body.data.id;
    await as(BOB).get(W).expect(200);
    image = (await upload(ALICE, png(1))).body.data;
    video = (await upload(ALICE, mp4())).body.data;
});
afterAll(() => db.pool.end());

describe('platform rules', () => {
    test('limits are applied per platform, with where they came from', () => {
        expect(platforms.check('x', { body: 'a'.repeat(281), media: [] })).toEqual([expect.stringMatching(/limit is 280/)]);
        expect(platforms.check('instagram', { body: 'hi', hashtags: ['a', 'b', 'c', 'd', 'e', 'f'], media: [{ kind: 'image' }] })).toEqual([expect.stringMatching(/6 hashtags; the limit is 5/)]);
        expect(platforms.check('instagram', { body: 'hi', media: [] })).toEqual(['Needs an image or video.']);
        expect(platforms.check('youtube', { title: '', body: '<b>', media: [{ kind: 'image' }] })).toEqual(expect.arrayContaining(['A title is required.', 'Does not take image files.', 'The characters < and > are not allowed.']));
        // YouTube counts bytes, not characters.
        expect(platforms.check('youtube', { title: 't', body: 'é'.repeat(2501), media: [{ kind: 'video' }] })).toEqual([expect.stringMatching(/5002 bytes/)]);
        for (const p of platforms.list()) {
            expect(['official', 'secondary']).toContain(p.basis);
        }
    });

    test('queue slots follow the workspace clock, across daylight saving', () => {
        const slots = [{ day: 1, time: '09:00' }];
        const [first] = upcomingSlots(slots, 'Asia/Kolkata', new Date('2026-12-01T00:00:00Z'), 1);
        expect(first.toISOString()).toBe('2026-12-07T03:30:00.000Z');
        // London is UTC+1 in summer and UTC+0 in winter.
        expect(zonedToUtc('Europe/London', 2027, 2, 22, 9, 0).toISOString()).toBe('2027-03-22T09:00:00.000Z');
        expect(zonedToUtc('Europe/London', 2027, 2, 29, 9, 0).toISOString()).toBe('2027-03-29T08:00:00.000Z');
        expect(upcomingSlots(slots, 'Asia/Kolkata', new Date('2026-12-07T03:30:00Z'), 1)[0].toISOString()).toBe('2026-12-14T03:30:00.000Z');
    });
});

describe('library', () => {
    test('folders, titles and search; a stranger sees none of it', async () => {
        const folder = (await as(ALICE).post(`${W}/folders`, { name: 'Product' }).expect(201)).body.data;
        await as(ALICE).patch(`${W}/files/${image.id}`, { folderId: folder.id, title: 'Hero shot' }).expect(200);
        const found = (await as(ALICE).get(`${W}/files?q=hero`).expect(200)).body.data.items;
        expect(found.map((f) => f.id)).toEqual([image.id]);
        expect((await as(ALICE).get(`${W}/folders`).expect(200)).body.data[0]).toMatchObject({ name: 'Product', files: 1 });
        await as(BOB).get(`/v1/workspaces/${aliceWs}/files`).expect(404);
        expect((await as(BOB).get(`${W}/files`).expect(200)).body.data.items).toEqual([]);
        await as(BOB).patch(`${W}/files/${image.id}`, { title: 'mine' }).expect(404);
        await as(BOB).patch(`${W}/files/${image.id}`, { folderId: folder.id }).expect(404);
        await as(ALICE).delete(`${W}/folders/${folder.id}`).expect(200);
        expect((await as(ALICE).get(`${W}/files`).expect(200)).body.data.items.map((f) => f.id)).toContain(image.id);
    });
});

describe('brands', () => {
    test('a brand stores its identity and adds its style to a prompt in the open', async () => {
        const b = (await as(ALICE).post(`${W}/brands`, { name: 'Northwind', visualStyle: 'soft daylight, editorial', colors: [{ name: 'Sea', hex: '#0a7c86' }], defaultHashtags: ['#North Wind', 'sea'], logoUploadId: image.id }).expect(201)).body.data;
        expect(b.defaultHashtags).toEqual(['NorthWind', 'sea']);
        expect(b.logoUrl).toMatch(/\/v1\/files\//);
        const applied = (await as(ALICE).post(`${W}/brands/${b.id}/apply`, { prompt: 'A water bottle.' }).expect(200)).body.data;
        expect(applied.prompt).toBe('A water bottle. soft daylight, editorial. colour palette #0a7c86.');
        await as(ALICE).post(`${W}/brands`, { name: 'x', colors: [{ name: 'bad', hex: 'red' }] }).expect(400);
        await as(BOB).get(`${W}/brands/${b.id}`).expect(404);
        await as(BOB).post(`${W}/brands`, { name: 'Copy', logoUploadId: image.id }).expect(400);
        await as(ALICE).post(`${W}/snippets`, { kind: 'caption', name: 'Launch', body: 'Meet {product}', brandId: b.id }).expect(201);
        expect((await as(ALICE).get(`${W}/snippets?kind=caption`).expect(200)).body.data).toHaveLength(1);
        expect((await as(BOB).get(`${W}/snippets`).expect(200)).body.data).toEqual([]);
    });
});

describe('posts', () => {
    test('each platform gets its own text and its own problems', async () => {
        const p = (await draft({ body: 'b'.repeat(300), mediaIds: [image.id], hashtags: ['launch'], targets: [{ platform: 'linkedin' }, { platform: 'x' }, { platform: 'youtube', title: 'Film' }] }).expect(201)).body.data;
        const by = Object.fromEntries(p.targets.map((t) => [t.platform, t]));
        expect(by.linkedin.problems).toEqual([]);
        expect(by.x.problems.join()).toMatch(/limit is 280/);
        expect(by.youtube.problems).toContain('Does not take image files.');
        expect(by.linkedin.text).toBe(`${'b'.repeat(300)}\n\n#launch`);
        const refused = await as(ALICE).post(`${W}/posts/${p.id}/schedule`, { at: later() }).expect(400);
        expect(refused.body.error.details.targets.length).toBeGreaterThan(0);
        const fixed = (await as(ALICE).patch(`${W}/posts/${p.id}`, { revision: p.revision, targets: [{ platform: 'linkedin' }, { platform: 'x', body: 'Short version' }, { platform: 'youtube', title: 'Film' }], mediaIds: [video.id] }).expect(200)).body.data;
        expect(fixed.targets.every((t) => t.problems.length === 0)).toBe(true);
    });

    test('a stale edit is refused', async () => {
        const p = (await draft().expect(201)).body.data;
        await as(ALICE).patch(`${W}/posts/${p.id}`, { revision: p.revision, body: 'first' }).expect(200);
        const res = await as(ALICE).patch(`${W}/posts/${p.id}`, { revision: p.revision, body: 'second' }).expect(409);
        expect(res.body.error.code).toBe('STALE_REVISION');
    });

    test('nobody outside the workspace can read, change or attach to a post', async () => {
        const p = (await draft().expect(201)).body.data;
        await as(BOB).get(`${W}/posts/${p.id}`).expect(404);
        await as(BOB).get(`/v1/workspaces/${aliceWs}/posts/${p.id}`).expect(404);
        await as(BOB).patch(`${W}/posts/${p.id}`, { body: 'x' }).expect(404);
        await as(BOB).delete(`${W}/posts/${p.id}`).expect(404);
        await as(BOB).post(`${W}/posts`, { title: 'steal', mediaIds: [image.id] }).expect(404);
    });

    test('a due post is handed back to publish by hand, then recorded per platform', async () => {
        const p = (await draft({ targets: [{ platform: 'linkedin' }, { platform: 'x' }] }).expect(201)).body.data;
        await as(ALICE).post(`${W}/posts/${p.id}/schedule`, { at: new Date(Date.now() - 3_600_000).toISOString() }).expect(400);
        await as(ALICE).post(`${W}/posts/${p.id}/schedule`, { at: later() }).expect(200);
        expect(await posts.releaseDue()).toBe(0);
        await db.query("UPDATE posts SET scheduled_at = now() - interval '1 minute' WHERE id = $1", [p.id]);
        expect(await posts.releaseDue()).toBe(1);
        const due = (await as(ALICE).get(`${W}/posts/${p.id}`).expect(200)).body.data;
        expect(due.status).toBe('due');
        expect(due.targets.map((t) => t.status)).toEqual(['due', 'due']);
        const note = (await as(ALICE).get('/v1/notifications').expect(200)).body.data.items[0];
        expect(note.kind).toBe('social.due');
        // The link names its workspace, so it opens even when another one is selected.
        expect(note.link).toBe(`/dashboard/social/posts/${p.id}?ws=${aliceWs}`);
        const [li, x] = due.targets;
        await as(ALICE).post(`${W}/posts/${p.id}/targets/${li.id}/outcome`, { outcome: 'published', url: 'https://www.linkedin.com/posts/example' }).expect(200);
        const half = (await as(ALICE).get(`${W}/posts/${p.id}`).expect(200)).body.data;
        expect(half.status).toBe('due');
        const done = (await as(ALICE).post(`${W}/posts/${p.id}/targets/${x.id}/outcome`, { outcome: 'published' }).expect(200)).body.data;
        expect(done.status).toBe('published');
        await as(ALICE).patch(`${W}/posts/${p.id}`, { body: 'rewrite history' }).expect(409);
        await as(ALICE).post(`${W}/posts/${p.id}/targets/${x.id}/outcome`, { outcome: 'failed' }).expect(409);
    });

    test('a queue gives each post its own slot', async () => {
        const queue = (await as(ALICE).post(`${W}/queues`, { name: 'Mornings', slots: [{ day: 1, time: '09:00' }, { day: 4, time: '09:00' }] }).expect(201)).body.data[0];
        const times = [];
        for (let i = 0; i < 3; i += 1) {
            const p = (await draft().expect(201)).body.data;
            const q = (await as(ALICE).post(`${W}/posts/${p.id}/queue`, { queueId: queue.id }).expect(200)).body.data;
            expect(q.status).toBe('scheduled');
            times.push(q.scheduledAt);
        }
        expect(new Set(times).size).toBe(3);
        expect([...times].sort()).toEqual(times);
    });

    test('hashtag sets and accounts are plain records, never "connected"', async () => {
        await as(ALICE).post(`${W}/hashtag-sets`, { name: 'Sea', tags: ['#sea', 'ocean life'] }).expect(201);
        expect((await as(ALICE).get(`${W}/hashtag-sets`).expect(200)).body.data[0].tags).toEqual(['sea', 'oceanlife']);
        const accounts = (await as(ALICE).post(`${W}/social-accounts`, { platform: 'instagram', handle: '@northwind' }).expect(201)).body.data;
        expect(accounts).toEqual([expect.objectContaining({ handle: 'northwind', connected: false })]);
        await as(ALICE).post(`${W}/social-accounts`, { platform: 'myspace', handle: 'x' }).expect(400);
    });
});

describe('team content', () => {
    test('viewers read, editors write, and deleting the team removes it all', async () => {
        const team = (await as(ALICE).post('/v1/workspaces', { name: 'Crew' }).expect(201)).body.data.id;
        const inv = (await as(ALICE).post(`/v1/workspaces/${team}/invites`, { role: 'viewer' }).expect(201)).body.data;
        await as(BOB).post('/v1/workspaces/invites/accept', { token: inv.token }).expect(200);
        const T = `/v1/workspaces/${team}`;
        const file = (await upload(ALICE, png(5), T)).body.data;
        const post = (await as(ALICE).post(`${T}/posts`, { title: 'Shared', mediaIds: [file.id] }).expect(201)).body.data;
        await as(BOB).get(`${T}/posts/${post.id}`).expect(200);
        await as(BOB).post(`${T}/posts`, { title: 'nope' }).expect(403);
        await as(BOB).delete(`${T}/files/${file.id}`).expect(403);
        // A personal file cannot be smuggled into a team post.
        await as(ALICE).post(`${T}/posts`, { title: 'mix', mediaIds: [image.id] }).expect(404);
        await as(ALICE).delete(T).expect(200);
        expect((await db.query('SELECT 1 FROM posts WHERE organization_id = $1', [team])).rows).toHaveLength(0);
        expect((await db.query('SELECT deleted_at FROM uploads WHERE id = $1', [file.id])).rows[0].deleted_at).not.toBeNull();
    });
});

describe('data rights', () => {
    test('export includes brands and posts; erasure removes them', async () => {
        const data = (await as(ALICE).get('/v1/me/export').expect(200)).body;
        expect(data.brands.map((b) => b.name)).toContain('Northwind');
        expect(data.socialPosts.length).toBeGreaterThan(0);
        await as(ALICE).post('/v1/me/erase', { confirm: 'DELETE MY DATA' }).expect(200);
        for (const table of ['posts', 'brands', 'brand_snippets', 'social_profiles', 'hashtag_sets', 'publishing_queues']) {
            expect((await db.query(`SELECT 1 FROM ${table} WHERE organization_id = $1`, [aliceWs])).rows).toHaveLength(0);
        }
    });
});

describe('deleting a brand', () => {
    const T = token('brand-deleter');

    test('takes its saved prompts with it and leaves posts and files editable', async () => {
        await as(T).get(W).expect(200);
        const brand = (await as(T).post(`${W}/brands`, { name: 'Gone' }).expect(201)).body.data;
        const file = (await upload(T, png(7))).body.data;
        await as(T).patch(`${W}/files/${file.id}`, { brandId: brand.id }).expect(200);
        await as(T).post(`${W}/snippets`, { kind: 'caption', name: 'orphan', body: 'x', brandId: brand.id }).expect(201);
        await as(T).post(`${W}/snippets`, { kind: 'caption', name: 'general', body: 'y' }).expect(201);
        const post = (await as(T).post(`${W}/posts`, { title: 'Uses it', brandId: brand.id }).expect(201)).body.data;

        const flow = (await as(T).post(`${W}/workflows`, { name: 'f', definition: { steps: [{ key: 'p', type: 'create_post', config: { title: 't', brandId: brand.id } }] } }).expect(201)).body.data;
        await as(T).delete(`${W}/brands/${brand.id}`).expect(200);

        const saved = (await as(T).get(`${W}/workflows/${flow.id}`).expect(200)).body.data;
        expect(saved.definition.steps[0].config.brandId).toBeUndefined();
        await as(T).patch(`${W}/workflows/${flow.id}`, { definition: saved.definition }).expect(200);

        expect((await as(T).get(`${W}/snippets`).expect(200)).body.data.map((s) => s.name)).toEqual(['general']);
        const after = (await as(T).get(`${W}/posts/${post.id}`).expect(200)).body.data;
        expect(after.brandId).toBeNull();
        // The editor sends back what it was given: that must still save.
        await as(T).patch(`${W}/posts/${post.id}`, { title: 'Edited', brandId: after.brandId, revision: after.revision }).expect(200);
        const files = (await as(T).get(`${W}/files`).expect(200)).body.data.items;
        expect(files.find((f) => f.id === file.id).brandId).toBeNull();
    });
});

describe('brand accounts', () => {
    test('a brand remembers its own accounts and refuses another workspace\'s', async () => {
        const mine = (await as(ALICE).post(`${W}/social-accounts`, { platform: 'linkedin', handle: 'brandacct' }).expect(201)).body.data.find((a) => a.handle === 'brandacct');
        const theirs = (await as(BOB).post(`${W}/social-accounts`, { platform: 'linkedin', handle: 'other' }).expect(201)).body.data[0];
        const brand = (await as(ALICE).post(`${W}/brands`, { name: 'With accounts', preferences: { accounts: [mine.id] } }).expect(201)).body.data;
        expect(brand.preferences.accounts).toEqual([mine.id]);
        await as(ALICE).patch(`${W}/brands/${brand.id}`, { preferences: { accounts: [theirs.id] } }).expect(400);
    });
});
