'use strict';
const config = require('../../config/appConfig');
const { pool, query, inWorkspace } = require('../../db');
const { migrate } = require('../../migrate');
const sites = require('../../service/sites');
const audits = require('../../service/audits');
const emails = require('../../service/emails');
const workspaces = require('../../service/workspaces');

let a, site;
const URL_ = 'https://shop.example.com/';
beforeAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await migrate({ log: () => {} });
    config.email = { serviceUrl: 'http://mail.internal', appUrl: 'https://seo.example' };
    a = await workspaces.create('Alpha', { userId: '10', email: 'a@example.com' });
    await pool.query("INSERT INTO members (workspace_id, user_id, email, role) VALUES ($1, '11', 'view@example.com', 'viewer')", [a.id]);
    site = await inWorkspace(a, () => sites.create({ name: 'Shop <b>\nX', url: 'shop.example.com' }));
    await pool.query('UPDATE sites SET verified_at = now()');
    await pool.query('UPDATE workspaces SET audits_daily = NULL');
});
afterAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await pool.end();
});

const finding = (checkId, severity) => ({ checkId, severity, url: URL_, subject: '', message: 'm', evidence: '' });
async function audit(findings, requestedBy = '10') {
    await inWorkspace(a, () => audits.request(site.id, requestedBy));
    await audits.runNext({ engine: async () => ({ complete: true, checkedUrls: [URL_], findings }) });
}
const queued = async () => (await pool.query('SELECT recipient, kind, subject, html FROM emails ORDER BY id')).rows;

test('the team hears of new serious problems, not of the first audit or of nothing new', async () => {
    await audit([finding('missing-title', 'high')]);
    await audit([finding('missing-title', 'high')]);
    expect(await queued()).toEqual([]);
    await audit([finding('missing-title', 'high'), finding('noindex', 'critical')]);
    const mail = await queued();
    // Viewers and strangers get nothing.
    expect(mail.map((m) => [m.recipient, m.kind])).toEqual([['a@example.com', 'alert']]);
    expect(mail[0].html).toContain('1 new serious problem');
    expect(mail[0].html).toContain('Shop &lt;b&gt;');
    expect(mail[0].subject).not.toContain('\n');
});

test('someone who turned alerts off gets none, and cannot change a colleague', async () => {
    await pool.query('DELETE FROM emails');
    expect(await inWorkspace(a, () => emails.choose('10', { alerts: false }))).toEqual({ alerts: false, monthly: true });
    await audit([finding('missing-title', 'high'), finding('page-error', 'critical')]);
    expect(await queued()).toEqual([]);
    expect((await inWorkspace(a, () => emails.preferences('11'))).alerts).toBe(true);
    await expect(inWorkspace(a, () => query('SELECT * FROM emails'))).rejects.toThrow('permission denied');
});

test('the monthly summary is queued once a month for followed websites', async () => {
    await pool.query('DELETE FROM emails');
    expect(await emails.monthly()).toBe(0);
    await pool.query("UPDATE audits SET finished_at = finished_at - interval '10 days' WHERE ctid = (SELECT ctid FROM audits ORDER BY created_at LIMIT 1)");
    expect(await emails.monthly()).toBe(1);
    expect(await emails.monthly()).toBe(0);
    expect((await queued()).map((m) => m.kind)).toEqual(['monthly']);
});

test('admins are reminded once before a plan ends', async () => {
    await pool.query('DELETE FROM emails');
    await pool.query("UPDATE workspaces SET plan = 'owner', plan_until = now() + interval '3 days' WHERE id = $1", [a.id]);
    await emails.renewals();
    await emails.renewals();
    expect((await queued()).map((m) => [m.recipient, m.kind])).toEqual([['a@example.com', 'renewal']]);
});

test('mail is handed to the notification service once, and tried again later if refused', async () => {
    const calls = [];
    expect(await emails.deliver(async () => ({ ok: false, status: 503 }))).toBe(0);
    expect(await emails.deliver(async () => { throw new Error('should not be due yet'); })).toBe(0);
    await pool.query('UPDATE emails SET not_before = now()');
    expect(await emails.deliver(async (url, init) => { calls.push({ url, init }); return { ok: true }; })).toBe(1);
    await pool.query('UPDATE emails SET not_before = now()');
    expect(await emails.deliver(async () => ({ ok: true }))).toBe(0);
    expect(calls[0].url).toBe('http://mail.internal/v1/notifications/email');
    expect(calls[0].init.headers['x-internal-secret']).toBe('test-internal-secret');
    expect(JSON.parse(calls[0].init.body)).toMatchObject({ to: 'a@example.com', idempotencyKey: expect.stringContaining('rankdesk:renewal:') });
});
