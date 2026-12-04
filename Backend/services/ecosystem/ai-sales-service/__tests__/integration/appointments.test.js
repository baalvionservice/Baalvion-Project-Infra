'use strict';
const request = require('supertest');
const { loopback } = require('../../testing/loopback');
const { createAuthServer } = require('@baalvion/auth-node');
const app = loopback(require('../../app'));
const { pool } = require('../../db');
const { migrate } = require('../../migrate');
const appointments = require('../../service/appointments');
const workspaces = require('../../service/workspaces');
const slots = require('../../domain/slots');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId, roles = ['owner']) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles })}` };
    return {
        get: (url) => request(app).get(`/v1${url}`).set(header),
        post: (url, body) => request(app).post(`/v1${url}`).set(header).send(body),
        put: (url, body) => request(app).put(`/v1${url}`).set(header).send(body),
    };
};
const owner = () => as('drrao');
const everyDay = (start = 600, end = 780) => [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, start, end }));
const today = () => slots.localDate(new Date(), 'Asia/Kolkata');
const ahead = (days) => slots.addDays(today(), days);
const at = (days, minute) => slots.instantAt(ahead(days), minute, 'Asia/Kolkata').toISOString();

let ws;
let workspace;
let doctor;
let count = 0;
const person = (extra = {}) => {
    count += 1;
    return { calendarId: doctor.id, startsAt: at(2, 600), name: `Patient ${count}`, phone: `98200000${String(count).padStart(2, '0')}`, ...extra };
};
const book = (fields) => owner().post(`${ws}/appointments`, fields);
const view = async (days) => (await owner().get(`${ws}/appointments?day=${ahead(days)}`)).body.data;

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
    const made = await workspaces.create('drrao', { name: 'Rao Clinic', ownerUserId: 'drrao' });
    ws = `/workspaces/${made.id}`;
    workspace = await workspaces.membership(made.id, 'drrao');
    doctor = (await owner().post(`${ws}/calendars`, { name: 'Dr Rao', slotMinutes: 30, hours: everyDay() })).body.data;
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

describe('calendars', () => {
    test('names are unique and hours cannot overlap', async () => {
        expect((await owner().post(`${ws}/calendars`, { name: 'dr rao', slotMinutes: 30, hours: everyDay() })).status).toBe(409);
        const clash = [{ day: 1, start: 600, end: 700 }, { day: 1, start: 650, end: 800 }];
        expect((await owner().post(`${ws}/calendars`, { name: 'Dr Two', slotMinutes: 30, hours: clash })).status).toBe(400);
    });

    test('front-desk staff book but cannot change calendars, and outsiders see nothing', async () => {
        await workspaces.setMember(workspace.id, 'drrao', { userId: 'desk', role: 'sales' });
        expect((await as('desk').get(`${ws}/appointments?day=${ahead(1)}`)).status).toBe(200);
        expect((await as('desk').post(`${ws}/calendars`, { name: 'Mine', slotMinutes: 30, hours: everyDay() })).status).toBe(403);
        expect((await as('stranger').get(`${ws}/calendars`)).status).toBe(404);
    });

    test('another business cannot book into this calendar', async () => {
        const other = await workspaces.create('other', { name: 'Other Clinic', ownerUserId: 'other' });
        expect((await as('other').post(`/workspaces/${other.id}/appointments`, person())).status).toBe(404);
    });
});

describe('booking', () => {
    test('takes only a free slot, once', async () => {
        const first = person({ startsAt: at(1, 600) });
        const made = await book(first);
        expect(made.body.data).toMatchObject({ status: 'booked', source: 'desk', calendarName: 'Dr Rao', phone: expect.stringMatching(/^\+91/) });
        expect((await book(person({ startsAt: at(1, 600) }))).status).toBe(409);
        expect((await book(person({ startsAt: at(1, 615) }))).status).toBe(409);
        expect((await book(person({ startsAt: at(1, 480) }))).status).toBe(409);
        expect((await book(person({ startsAt: at(-1, 600) }))).status).toBe(409);
        expect((await book(person({ startsAt: at(1, 630), phone: '12' }))).status).toBe(400);
        const day = await view(1);
        expect(day.calendars[0].appointments).toHaveLength(1);
        expect(day.calendars[0].free).not.toContain(at(1, 600));
        expect(day.calendars[0].free).toContain(at(1, 630));
    });

    test('two requests for one slot leave one booking', async () => {
        const answers = await Promise.all([book(person({ startsAt: at(3, 600) })), book(person({ startsAt: at(3, 600) }))]);
        expect(answers.map((a) => a.status).sort()).toEqual([201, 409]);
    });

    test('moving frees the old time, and cancelling frees the new one', async () => {
        const made = (await book(person({ startsAt: at(4, 600) }))).body.data;
        const url = `${ws}/appointments/${made.id}`;
        expect((await owner().post(`${url}/move`, { startsAt: at(4, 660) })).body.data.startsAt).toBe(at(4, 660));
        expect((await view(4)).calendars[0].free).toContain(at(4, 600));
        expect((await owner().post(`${url}/close`, { status: 'attended' })).status).toBe(409);
        expect((await owner().post(`${url}/close`, { status: 'cancelled' })).status).toBe(200);
        expect((await owner().post(`${url}/move`, { startsAt: at(4, 600) })).status).toBe(409);
        expect((await view(4)).calendars[0].free).toContain(at(4, 660));
    });

    test('attendance is recorded once the time has come', async () => {
        const made = (await book(person({ startsAt: at(5, 600) }))).body.data;
        const later = new Date(Date.parse(at(5, 640)));
        expect(await appointments.close(workspace, 'drrao', made.id, { status: 'missed' }, later)).toMatchObject({ status: 'missed' });
    });
});

describe('a day off', () => {
    test('marks everyone booked that day and stops new bookings until the day is given back', async () => {
        const a = (await book(person({ startsAt: at(6, 600) }))).body.data;
        const b = (await book(person({ startsAt: at(6, 630) }))).body.data;
        const keep = (await book(person({ startsAt: at(7, 600) }))).body.data;
        const off = await owner().post(`${ws}/calendars/${doctor.id}/days-off`, { day: ahead(6), reason: 'Conference' });
        expect(off.body.data.affected.sort()).toEqual([a.id, b.id].sort());
        const day = await view(6);
        expect(day.calendars[0]).toMatchObject({ dayOff: 'Conference', free: [] });
        expect(day.needsNewTime.map((x) => x.id)).toEqual(expect.arrayContaining([a.id, b.id]));
        expect(day.needsNewTime.map((x) => x.id)).not.toContain(keep.id);
        expect((await book(person({ startsAt: at(6, 660) }))).status).toBe(409);
        expect((await owner().post(`${ws}/appointments/${a.id}/move`, { startsAt: at(7, 630) })).body.data.status).toBe('booked');
        expect((await owner().post(`${ws}/calendars/${doctor.id}/days-off/remove`, { day: ahead(6) })).status).toBe(200);
        expect((await view(6)).calendars[0].free.length).toBeGreaterThan(0);
        expect((await owner().post(`${ws}/calendars/${doctor.id}/days-off`, { day: ahead(-1) })).status).toBe(400);
    });

    test('a calendar with people coming cannot be closed', async () => {
        expect((await owner().post(`${ws}/calendars/${doctor.id}/close`)).status).toBe(409);
    });
});
