'use strict';
// Abuse controls: generation limits (including simultaneous requests), the event log, signup
// clustering that stays fair to shared networks, and what staff can see and do.
const { token } = require('./auth');

process.env.RATE_LIMIT_IP_PER_MIN = '100000';
process.env.RATE_LIMIT_GENERATE_PER_MIN = '1000';
process.env.FAL_KEY = 'test-fal-key';

const request = require('supertest');
const { db, resetSchema, openForCustomers } = require('./helpers');
const app = require('../index');
const settings = require('../service/settings');
const users = require('../service/users');
const wallet = require('../service/wallet');
const abuse = require('../service/abuse');

const A = '/v1/admin';
const staff = (role) => token(`staff-${role}`, { businesses: { ai: role } });
const generate = (t) => request(app).post('/v1/generations').set('Authorization', t).send({ modelId: 'flux-schnell', params: { prompt: 'a lighthouse' } });
const setLimits = async (limits) => {
    await db.query("INSERT INTO settings (key, value) VALUES ('generation_limits', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [JSON.stringify(limits)]);
    settings.invalidate();
};
const setSetting = async (key, value) => {
    await db.query('INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [key, JSON.stringify(value)]);
    settings.invalidate();
};
const idOf = async (t) => (await request(app).get('/v1/me').set('Authorization', t).expect(200)).body.data.userId;
const eventsOf = async (userId, kind) => (await db.query('SELECT * FROM abuse_events WHERE user_id = $1 AND kind = $2', [userId, kind])).rows;

beforeAll(async () => {
    await resetSchema();
    await openForCustomers();
});
afterAll(async () => { await db.pool.end(); });

describe('generation limits', () => {
    test('a free account stops at its daily limit, and the refusal is logged', async () => {
        await setLimits({ free: { daily: 2, monthly: 20 }, paid: { daily: 300, monthly: 5000 } });
        const t = token('limit-daily');
        await idOf(t); // opening the account is what grants the free credits
        await generate(t).expect((r) => expect(r.status).toBeLessThan(300));
        await generate(t).expect((r) => expect(r.status).toBeLessThan(300));
        const third = await generate(t);
        expect(third.status).toBe(429);
        expect(third.body.error.code).toBe('DAILY_LIMIT_REACHED');
        expect(third.body.error.message).toMatch(/limit of 2/);
        const events = await eventsOf(await idOf(t), 'limit_daily');
        expect(events).toHaveLength(1);
        expect(events[0].detail).toMatchObject({ limit: 2, used: 2, plan: 'free' });
        // The refusal reserved nothing.
        expect((await request(app).get('/v1/me').set('Authorization', t).expect(200)).body.data.credits.available).toBe(28);
    });

    test('the monthly limit applies even when the daily one is generous', async () => {
        await setLimits({ free: { daily: 50, monthly: 1 }, paid: { daily: 300, monthly: 5000 } });
        const t = token('limit-monthly');
        await idOf(t); // opening the account is what grants the free credits
        await generate(t).expect((r) => expect(r.status).toBeLessThan(300));
        const second = await generate(t);
        expect(second.status).toBe(429);
        expect(second.body.error.code).toBe('MONTHLY_LIMIT_REACHED');
    });

    test('simultaneous requests cannot slip past the limit', async () => {
        await setLimits({ free: { daily: 3, monthly: 20 }, paid: { daily: 300, monthly: 5000 } });
        const t = token('limit-race');
        await idOf(t); // opening the account is what grants the free credits
        const results = await Promise.all(Array.from({ length: 10 }, () => generate(t)));
        const ok = results.filter((r) => r.status < 300);
        expect(ok).toHaveLength(3);
        expect(results.filter((r) => r.status === 429)).toHaveLength(7);
        const { rows: [{ n }] } = await db.query('SELECT COUNT(*)::int AS n FROM generation_jobs WHERE user_id = $1', [await idOf(t)]);
        expect(n).toBe(3);
        // Three reservations, no more.
        expect((await request(app).get('/v1/me').set('Authorization', t).expect(200)).body.data.credits.available).toBe(27);
    });

    test('a failed or cancelled generation does not use up the allowance', async () => {
        await setLimits({ free: { daily: 1, monthly: 20 }, paid: { daily: 300, monthly: 5000 } });
        const t = token('limit-failed');
        await idOf(t); // opening the account is what grants the free credits
        const first = await generate(t);
        expect(first.status).toBeLessThan(300);
        await db.query("UPDATE generation_jobs SET status = 'failed' WHERE user_id = $1", [await idOf(t)]);
        await generate(t).expect((r) => expect(r.status).toBeLessThan(300));
    });

    test('someone with purchased credits gets the paid limits', async () => {
        await setLimits({ free: { daily: 1, monthly: 20 }, paid: { daily: 4, monthly: 5000 } });
        const t = token('limit-paid');
        await idOf(t); // opening the account is what grants the free credits
        const id = await idOf(t);
        await db.tx((c) => wallet.grant(c, { userId: id, credits: 100, source: 'purchase', originRef: 'test:purchase', reason: 'test fixture' }));
        for (let i = 0; i < 4; i += 1) await generate(t).expect((r) => expect(r.status).toBeLessThan(300));
        const fifth = await generate(t);
        expect(fifth.status).toBe(429);
        expect(fifth.body.error.code).toBe('DAILY_LIMIT_REACHED');
        expect((await eventsOf(id, 'limit_daily'))[0].detail.plan).toBe('paid');
    });

    test('a limit of zero means no limit', async () => {
        await setLimits({ free: { daily: 0, monthly: 0 }, paid: { daily: 0, monthly: 0 } });
        const t = token('limit-none');
        await idOf(t); // opening the account is what grants the free credits
        for (let i = 0; i < 3; i += 1) await generate(t).expect((r) => expect(r.status).toBeLessThan(300));
    });
});

describe('signup clustering', () => {
    const IP = '203.0.113.7';
    const make = (n, ip, prefix) => Promise.all(Array.from({ length: n }, (_, i) => users.provision(`${prefix}-${i}`, { ip })));

    beforeAll(async () => {
        // Every test user above came from one address (supertest's), which is itself a cluster: start clean.
        await db.query('DELETE FROM abuse_flags');
        await db.query('DELETE FROM abuse_events');
        await db.query('DELETE FROM signup_signals');
        // Other people from other networks, so a busy address is not mistaken for a proxy.
        for (const [i, ip] of ['192.0.2.1', '192.0.2.2', '192.0.2.3'].entries()) await users.provision(`elsewhere-${i}`, { ip });
    });

    test('a few accounts on a shared network are never flagged', async () => {
        await make(4, IP, 'office');
        expect((await db.query("SELECT 1 FROM abuse_flags")).rows).toHaveLength(0);
    });

    test('the raw address is never stored', async () => {
        const dump = JSON.stringify((await db.query('SELECT * FROM signup_signals')).rows);
        expect(dump).not.toContain(IP);
        expect(dump).toContain(abuse.hashIp(IP));
    });

    test('five accounts in a day flag the newest for review, and nobody loses free credits yet', async () => {
        const [late] = await make(1, IP, 'office-extra');
        const flags = (await db.query("SELECT * FROM abuse_flags WHERE user_id = $1", [late.id])).rows;
        expect(flags).toHaveLength(1);
        expect(flags[0]).toMatchObject({ kind: 'review', status: 'open' });
        expect(await eventsOf(late.id, 'signup_cluster')).toHaveLength(1);
        expect(await users.ensureFreeGrant(late.id, true)).toMatchObject({ granted: true });
    });

    test('free credits are held at ten accounts only once staff have confirmed the address is real', async () => {
        const made = [];
        for (let i = 0; i < 5; i += 1) made.push((await users.provision(`crowd-${i}`, { ip: IP })));
        const tenth = made[made.length - 1];
        expect((await db.query("SELECT 1 FROM abuse_flags WHERE user_id = $1 AND kind = 'free_grant_hold'", [tenth.id])).rows).toHaveLength(0);
        expect(await eventsOf(tenth.id, 'free_grant_hold_skipped')).not.toHaveLength(0);

        await setSetting('abuse_ip_trusted', true);
        const eleventh = await users.provision('crowd-11', { ip: IP });
        const held = (await db.query("SELECT * FROM abuse_flags WHERE user_id = $1 AND kind = 'free_grant_hold'", [eleventh.id])).rows;
        expect(held).toHaveLength(1);
        expect(await users.ensureFreeGrant(eleventh.id, true)).toEqual({ granted: false, reason: 'held_for_review' });

        // Staff release it, and the next visit grants the credits.
        const adminTok = staff('admin');
        const released = await request(app).post(`${A}/abuse/flags/${held[0].id}/resolve`).set('Authorization', adminTok).send({ action: 'release', reason: 'a school, checked' }).expect(200);
        expect(released.body.data.status).toBe('released');
        expect(await users.ensureFreeGrant(eleventh.id, true)).toMatchObject({ granted: true });
    });

    test('if most signups share one address, it is treated as a proxy and nobody is flagged', async () => {
        await db.query('DELETE FROM abuse_flags');
        await db.query('DELETE FROM abuse_events');
        await db.query('DELETE FROM signup_signals');
        const proxy = '198.51.100.9';
        for (let i = 0; i < 12; i += 1) await users.provision(`behind-proxy-${i}`, { ip: proxy });
        // Flags can only come from the first nine (before ten signals exist); none after that.
        const late = (await db.query("SELECT COUNT(*)::int AS n FROM abuse_flags f JOIN users u ON u.id = f.user_id WHERE u.platform_subject IN ('behind-proxy-9','behind-proxy-10','behind-proxy-11')")).rows[0].n;
        expect(late).toBe(0);
        expect((await db.query("SELECT 1 FROM abuse_events WHERE kind = 'ip_unreliable'")).rows).toHaveLength(1);
    });

    test('X-Forwarded-For is only trusted when the deployment says so', () => {
        const req = { headers: { 'x-forwarded-for': '192.0.2.50, 10.0.0.2' }, ip: '10.0.0.2' };
        expect(abuse.clientIp(req)).toBe('10.0.0.2');
        process.env.CLIENT_IP_SOURCE = 'first_forwarded';
        expect(abuse.clientIp(req)).toBe('192.0.2.50');
        expect(abuse.clientIp({ headers: { 'x-forwarded-for': 'not-an-ip' }, ip: '10.0.0.2' })).toBe('10.0.0.2');
        process.env.CLIENT_IP_SOURCE = 'cf_connecting_ip';
        expect(abuse.clientIp({ headers: { 'cf-connecting-ip': '198.51.100.7', 'x-forwarded-for': '192.0.2.50' }, ip: '10.0.0.2' })).toBe('198.51.100.7');
        expect(abuse.clientIp({ headers: { 'cf-connecting-ip': 'junk' }, ip: '10.0.0.2' })).toBe('10.0.0.2');
        delete process.env.CLIENT_IP_SOURCE;
    });
});

describe('staff controls', () => {
    test('support can look but only an admin can decide', async () => {
        await db.query('DELETE FROM abuse_flags');
        const sub = await users.provision('flagged-user', { ip: null });
        await db.query("INSERT INTO abuse_flags (user_id, kind, reason) VALUES ($1, 'review', 'test')", [sub.id]);
        const open = (await request(app).get(`${A}/abuse/flags`).set('Authorization', staff('support')).expect(200)).body.data;
        expect(open).toHaveLength(1);
        await request(app).post(`${A}/abuse/flags/${open[0].id}/resolve`).set('Authorization', staff('support')).send({ action: 'dismiss', reason: 'no' }).expect(403);
        await request(app).get(`${A}/abuse/flags`).set('Authorization', token('plain-customer')).expect(403);
    });

    test('suspending from a flag blocks the account, is audited, and the next attempt is logged', async () => {
        const victim = token('to-suspend');
        const id = await idOf(victim);
        const { rows: [f] } = await db.query("INSERT INTO abuse_flags (user_id, kind, reason) VALUES ($1, 'review', 'bot-like usage') RETURNING id", [id]);
        await request(app).post(`${A}/abuse/flags/${f.id}/resolve`).set('Authorization', staff('admin')).send({ action: 'suspend', reason: 'automated generation' }).expect(200);
        expect((await db.query('SELECT status FROM users WHERE id = $1', [id])).rows[0].status).toBe('SUSPENDED');
        await request(app).get('/v1/me').set('Authorization', victim).expect(403);
        await request(app).get('/v1/me').set('Authorization', victim).expect(403);
        expect(await eventsOf(id, 'suspended_attempt')).toHaveLength(1); // logged once, not per request
        const audit = (await request(app).get(`${A}/audit?action=abuse.`).set('Authorization', staff('admin')).expect(200)).body.data;
        expect(JSON.stringify(audit)).toContain('abuse.flag.suspend');
        await request(app).post(`${A}/abuse/flags/${f.id}/resolve`).set('Authorization', staff('admin')).send({ action: 'dismiss', reason: 'again' }).expect(404);
    });

    test('summary, event search and one person’s usage are available', async () => {
        const t = token('limit-summary');
        await idOf(t); // opening the account is what grants the free credits
        const id = await idOf(t);
        await setLimits({ free: { daily: 1, monthly: 20 }, paid: { daily: 300, monthly: 5000 } });
        await generate(t);
        await generate(t); // refused, logged
        const sum = (await request(app).get(`${A}/abuse/summary?days=7`).set('Authorization', staff('support')).expect(200)).body.data;
        expect(sum.byKind.some((r) => r.kind === 'limit_daily')).toBe(true);
        const ev = (await request(app).get(`${A}/abuse/events?userId=${id}`).set('Authorization', staff('support')).expect(200)).body.data;
        expect(ev.map((e) => e.kind)).toContain('limit_daily');
        const usage = (await request(app).get(`${A}/users/${id}/usage`).set('Authorization', staff('support')).expect(200)).body.data;
        expect(usage).toMatchObject({ plan: 'free', usedToday: 1, limits: { daily: 1, monthly: 20 } });
        await request(app).get(`${A}/abuse/events?kind=%27%3B--`).set('Authorization', staff('support')).expect(200); // a plain string, not SQL
    });

    test('limits and thresholds are changed through settings, validated', async () => {
        const adminTok = staff('admin');
        await request(app).patch(`${A}/settings`).set('Authorization', adminTok).send({ generation_limits: { free: { daily: 7, monthly: 70 }, paid: { daily: 500, monthly: 9000 } } }).expect(200);
        expect((await settings.get('generation_limits')).free.daily).toBe(7);
        await request(app).patch(`${A}/settings`).set('Authorization', adminTok).send({ generation_limits: { free: { daily: -1, monthly: 5 }, paid: { daily: 1, monthly: 1 } } }).expect(400);
        await request(app).patch(`${A}/settings`).set('Authorization', adminTok).send({ abuse_signup_hold_per_ip_day: 1 }).expect(400);
    });
});

describe('old events are purged, recent ones kept', () => {
    test('retention removes only what has aged out', async () => {
        await db.query("INSERT INTO abuse_events (kind, created_at) VALUES ('old_event', now() - interval '200 days'), ('new_event', now())");
        await require('../service/retention').purge();
        const kinds = (await db.query("SELECT kind FROM abuse_events WHERE kind IN ('old_event', 'new_event')")).rows.map((r) => r.kind);
        expect(kinds).toEqual(['new_event']);
    });
});
