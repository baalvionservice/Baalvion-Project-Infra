'use strict';
// Our own developer API ships closed and answers as if it did not exist until staff open it.
const { token } = require('./auth');

process.env.RATE_LIMIT_IP_PER_MIN = '100000';

const request = require('supertest');
const { db, resetSchema } = require('./helpers');
const app = require('../index');
const settings = require('../service/settings');

const USER = token('gate-user');
const setOpen = async (open) => {
    await db.query("INSERT INTO settings (key, value) VALUES ('developer_api_open', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [JSON.stringify(open)]);
    settings.invalidate();
};

beforeAll(async () => {
    await resetSchema();
    await db.query("DELETE FROM settings WHERE key = 'developer_api_open'"); // a fresh install has no row
    settings.invalidate();
});
afterAll(async () => { await db.pool.end(); });

describe('developer API gate', () => {
    test('a fresh install has the developer API closed, whatever the caller sends', async () => {
        await request(app).get('/api/v1/models').set('Authorization', 'Bearer bv_live_anything').expect(404);
        await request(app).get('/api/v1/credits').expect(404);
        await request(app).get('/v1/developer/keys').set('Authorization', USER).expect(404);
        await request(app).post('/v1/developer/keys').set('Authorization', USER).send({ name: 'x' }).expect(404);
        await request(app).get('/v1/developer/usage').set('Authorization', USER).expect(404);
    });

    test('the public catalogue tells the website it is closed', async () => {
        const body = (await request(app).get('/v1/billing/catalogue').expect(200)).body.data;
        expect(body.developerApiOpen).toBe(false);
    });

    test('the rest of the app is unaffected while it is closed', async () => {
        await request(app).get('/health').expect(200);
        await request(app).get('/v1/me').set('Authorization', USER).expect(200);
    });

    test('opening it in settings makes it reachable, and closing it shuts it again', async () => {
        await setOpen(true);
        await request(app).get('/v1/developer/keys').set('Authorization', USER).expect(200);
        await request(app).get('/api/v1/models').expect(401); // reachable now: it asks for a key
        expect((await request(app).get('/v1/billing/catalogue').expect(200)).body.data.developerApiOpen).toBe(true);
        await setOpen(false);
        await request(app).get('/v1/developer/keys').set('Authorization', USER).expect(404);
        await request(app).get('/api/v1/models').expect(404);
    });
});
