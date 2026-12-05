'use strict';
const request = require('supertest');
const app = require('../../app');
const config = require('../../config/appConfig');
const { pool, query, inWorkspace } = require('../../db');
const { migrate } = require('../../migrate');
const publicChecks = require('../../service/publicChecks');
const workspaces = require('../../service/workspaces');
const leads = require('../../service/leads');

let alpha, beta, form;
beforeAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await migrate({ log: () => {} });
    alpha = await workspaces.create('Alpha Agency', { userId: '10', email: 'a@example.com' });
    beta = await workspaces.create('Beta', { userId: '20', email: 'b@example.com' });
    form = await inWorkspace(alpha, () => leads.settings());
});
afterAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await pool.end();
});

const finding = (checkId, severity = 'high') => ({ checkId, severity, url: 'https://shop.example.com/', subject: '', message: 'm', evidence: '' });
const answering = (findings) => ({ engine: async () => ({ url: 'https://shop.example.com/', title: 'Shop', findings, access: null, words: 5, schemaTypes: [] }) });
const check = (input, findings, who = '203.0.113.1') => publicChecks.create(input, who, answering(findings));

test('only our web app reaches the public routes', async () => {
    await request(app).get(`/public/widgets/${form.widgetKey}`).expect(403);
    await request(app).get(`/public/widgets/${form.widgetKey}`).set('x-public-key', 'wrong-public-key').expect(403);
    const shown = await request(app).get(`/public/widgets/${form.widgetKey}`).set('x-public-key', 'test-public-key').expect(200);
    expect(shown.body.data).toEqual({ name: 'Alpha Agency', color: null });
    for (const url of ['http://127.0.0.1/', 'file:///etc/passwd', 'http://localhost/', 'https://user:pw@example.com/', 'https://example.com:8443/']) {
        await request(app).post('/public/checks').set('x-public-key', 'test-public-key').send({ url }).expect(400);
    }
});

test('a later check of the same page shows what was fixed', async () => {
    const first = await check({ url: 'shop.example.com' }, [finding('missing-title'), finding('missing-h1', 'medium')]);
    expect((await publicChecks.read(first.id)).previous).toBeNull();
    // Asked again at once: the same report, and nothing runs.
    expect(await check({ url: 'https://shop.example.com/' }, [])).toEqual(first);
    config.publicCheck.reuseSeconds = 0;
    const second = await check({ url: 'shop.example.com' }, [finding('missing-h1', 'medium')]);
    const report = await publicChecks.read(second.id);
    expect(report.score).toBe(95);
    expect(report.previous.score).toBe(70);
    expect(report.previous.fixed.map((f) => f.checkId)).toEqual(['missing-title']);
    expect(report.visitor).toBeUndefined();
});

test('a visitor has a daily number of checks', async () => {
    await pool.query('DELETE FROM public_attempts');
    config.publicCheck.perVisitor = 1;
    await check({ url: 'a.example.com' }, [], '198.51.100.7');
    await expect(check({ url: 'b.example.com' }, [], '198.51.100.7')).rejects.toThrow('free checks');
    await check({ url: 'b.example.com' }, [], '198.51.100.8');
    config.publicCheck.perVisitor = 1000;
});

test('an enquiry needs consent and reaches only the business whose form it was', async () => {
    const input = { url: 'lead.example.com', widgetKey: form.widgetKey, email: 'Owner@Lead.example.com' };
    await expect(check(input, [])).rejects.toThrow('agree');
    const done = await check({ ...input, consent: true }, [finding('missing-title')]);
    await check({ ...input, consent: true }, []);
    const mine = await inWorkspace(alpha, () => leads.list());
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ email: 'owner@lead.example.com', reportId: done.id });
    await inWorkspace(beta, async () => {
        expect(await leads.list()).toEqual([]);
        expect((await query('DELETE FROM leads')).rowCount).toBe(0);
        await expect(query('SELECT * FROM public_checks')).rejects.toThrow('permission denied');
        await expect(query('UPDATE workspaces SET leads_monthly = 1000')).rejects.toThrow('permission denied');
        await leads.change({ brandName: 'Beta Co', brandColor: '#112233' });
    });
    expect((await publicChecks.widget(form.widgetKey)).name).toBe('Alpha Agency');
});

test('a form stops at the monthly number of enquiries', async () => {
    await pool.query('UPDATE workspaces SET leads_monthly = 1 WHERE id = $1', [alpha.id]);
    await expect(check({ url: 'more.example.com', widgetKey: form.widgetKey, email: 'x@example.com', consent: true }, [])).rejects.toThrow('not taking requests');
});
