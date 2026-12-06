'use strict';
const request = require('supertest');
const { createAuthServer } = require('@baalvion/auth-node');
const { loopback } = require('../../testing/loopback');
const app = loopback(require('../../app'));
const { pool } = require('../../db');
const { migrate } = require('../../migrate');
const workspaces = require('../../service/workspaces');
const alerts = require('../../service/alerts');
const followup = require('../../service/property/followup');
const { homesEmail, price } = require('../../domain/followup');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles: ['owner'] })}` };
    const send = (method) => (url, body) => request(app)[method](`/v1${url}`).set(header).send(body);
    return { get: send('get'), post: send('post'), put: send('put') };
};
const boss = as('boss');
const noon = new Date('2026-12-09T12:00:00+05:30');

let ws;
let base;
let sent;
const mailer = async (mail) => { sent.push(mail); return { status: 'sent' }; };
const buyer = async (body, needs = { configurations: ['2bhk'], budgetMax: '6000000', currency: 'INR' }) => {
    const lead = (await boss.post(`/workspaces/${ws.id}/imports`, { filename: 'x.csv', csv: `name,phone,email,consent_email,consent_date,consent_source\n${body}` }).expect(200)).body.data;
    const id = lead.rows[0].leadId;
    await boss.put(`${base}/buyers/${id}/needs`, needs).expect(200);
    return id;
};

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
    const made = await workspaces.create('boss', { name: 'Hill <Homes>', ownerUserId: 'boss', industry: 'real_estate' });
    ws = await workspaces.membership(made.id, 'boss');
    base = `/workspaces/${ws.id}/property`;
    await alerts.save(ws, 'boss', ['sales@hill.example.test']);
    const project = (await boss.post(`/workspaces/${ws.id}/projects`, { name: 'Hill View' }).expect(201)).body.data;
    await boss.put(`${base}/projects/${project.id}`, { city: 'Pune', locality: 'Baner', registrationNumber: '', possessionNote: '', description: '' });
    const one = (await boss.post(`${base}/projects/${project.id}/homes`, { code: 'A1', configuration: '2bhk', areaSqft: '640', price: '4800000', currency: 'INR', floor: '', note: '' }).expect(201)).body.data;
    await boss.post(`${base}/projects/${project.id}/homes`, { code: 'A2', configuration: '2bhk', areaSqft: '700', price: '5200000', currency: 'INR', floor: '', note: '' });
    await boss.post(`${base}/homes/approval`, { unitIds: [one.id], approved: true });
});

beforeEach(() => { sent = []; });

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

test('writes rupees the Indian way and keeps its words safe', () => {
    expect(price('INR', '4800000.00')).toBe('INR 48,00,000');
    expect(price('USD', '1234567')).toBe('USD 1,234,567');
    const mail = homesEmail({ business: 'Hill <Homes>', name: 'Asha', homes: [] });
    expect(mail.html).toContain('Hill &#60;Homes&#62;');
    expect(mail.text).toContain('STOP');
});

test('emails only the approved homes, only to someone who agreed, and says so on the record', async () => {
    const id = await buyer('Asha Mail,+919811200001,asha@example.test,yes,2026-12-01,Website form');
    expect(await followup.status(ws, id, noon)).toMatchObject({ canEmail: true, reasons: [] });
    expect(await followup.sendHomes(ws, 'boss', id, { send: mailer, now: noon })).toEqual({ status: 'sent', homes: 1 });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: 'asha@example.test', replyTo: 'sales@hill.example.test' });
    expect(sent[0].text).toContain('A1');
    expect(sent[0].text).not.toContain('A2');
    expect(sent[0].text).toContain('INR 48,00,000');
    await pool.query(`UPDATE ${SCHEMA}.buyer_emails SET sent_at = $1 WHERE lead_id = $2`, [new Date(noon.getTime() - 3_600_000), id]);
    const after = await followup.status(ws, id, noon);
    expect(after.sent).toHaveLength(1);
    expect(after.canEmail).toBe(false);
    await expect(followup.sendHomes(ws, 'boss', id, { send: mailer, now: noon })).rejects.toThrow('within the last day');
    expect(sent).toHaveLength(1);
});

test('does not email without agreement, an address or a need', async () => {
    const quietOne = await buyer('Quiet Mail,+919811200002,quiet@example.test,,,');
    await expect(followup.sendHomes(ws, 'boss', quietOne, { send: mailer, now: noon })).rejects.toThrow('not agreed');
    const none = await buyer('No Address,+919811200003,,yes,2026-12-01,Website form');
    await expect(followup.sendHomes(ws, 'boss', none, { send: mailer, now: noon })).rejects.toThrow('no email');
    const nothingFits = await buyer('Too Poor,+919811200004,poor@example.test,yes,2026-12-01,Form', { configurations: ['villa'], budgetMax: '1000000', currency: 'INR' });
    await expect(followup.sendHomes(ws, 'boss', nothingFits, { send: mailer, now: noon })).rejects.toThrow('No approved home');
    expect(sent).toEqual([]);
});

test('a failed send leaves no record of being sent, and a stranger cannot reach it', async () => {
    const id = await buyer('Fail Mail,+919811200005,fail@example.test,yes,2026-12-01,Form');
    await expect(followup.sendHomes(ws, 'boss', id, { send: async () => ({ status: 'failed' }), now: noon })).rejects.toThrow('could not be sent');
    expect(await followup.status(ws, id, noon)).toMatchObject({ sent: [], canEmail: true });
    await as('stranger').get(`${base}/buyers/${id}/email`).expect(404);
});
