'use strict';
// Guest list and VIP requests are open to everyone: no account, no pass. These tests pin the spam
// limits, the duplicate rule, the bot trap and "my bookings" matching by a confirmed email.
jest.mock('../config/appConfig', () => ({
    accessPass: { enforce: true, priceUsd: 50 },
    jwt: { jwksUri: 'http://127.0.0.1:9/jwks', issuer: 'test', audience: 'test' },
}));
jest.mock('../models', () => ({
    NightClub: { findOne: jest.fn(), findByPk: jest.fn() },
    ClubBooking: { findOne: jest.fn(), count: jest.fn(), create: jest.fn(), findAll: jest.fn() },
}));
jest.mock('../service/notifyEvents', () => ({ bookingReceived: jest.fn(), bookingDecided: jest.fn() }));

const { Op } = require('sequelize');
const db = require('../models');
const events = require('../service/notifyEvents');
const svc = require('../service/nightlifeService');

const club = { id: '11111111-1111-4111-8111-111111111111', slug: 'test-club', name: 'Test Club', status: 'active' };
const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const input = (over = {}) => ({
    firstName: 'Test', lastName: 'Person', email: 'Test@Example.com', phone: '+91 99999 99999',
    visitDate: inDays(3), males: 1, females: 1, ...over,
});

beforeEach(() => {
    jest.clearAllMocks();
    db.NightClub.findOne.mockResolvedValue(club);
    db.NightClub.findByPk.mockResolvedValue(club);
    db.ClubBooking.findOne.mockResolvedValue(null);
    db.ClubBooking.count.mockResolvedValue(0);
    db.ClubBooking.create.mockImplementation(async (row) => ({ id: 'b1', status: 'pending', ...row }));
});

describe('createBooking without an account', () => {
    it('saves the request with no user and notifies once', async () => {
        const out = await svc.createBooking('test-club', 'guest_list', input(), null);
        expect(db.ClubBooking.create).toHaveBeenCalledWith(expect.objectContaining({ user_id: null, email: 'test@example.com' }));
        expect(events.bookingReceived).toHaveBeenCalledTimes(1);
        expect(out.id).toBe('b1');
    });

    it('answers a repeat of the same request without a second booking, and without personal data', async () => {
        db.ClubBooking.findOne.mockResolvedValue({ id: 'b0', status: 'pending', email: 'test@example.com', phone: '1' });
        const out = await svc.createBooking('test-club', 'guest_list', input(), null);
        expect(out).toEqual({ id: 'b0', status: 'pending', alreadySent: true });
        expect(db.ClubBooking.create).not.toHaveBeenCalled();
        expect(events.bookingReceived).not.toHaveBeenCalled();
    });

    it('stops a sixth request from the same email or phone within a day', async () => {
        db.ClubBooking.count.mockResolvedValueOnce(5);
        await expect(svc.createBooking('test-club', 'guest_list', input(), null)).rejects.toMatchObject({ statusCode: 429 });
        const where = db.ClubBooking.count.mock.calls[0][0].where;
        expect(where[Op.or]).toEqual([{ email: 'test@example.com' }, { phone: '+91 99999 99999' }]);
        expect(db.ClubBooking.create).not.toHaveBeenCalled();
    });

    it('caps requests without an account across the site', async () => {
        db.ClubBooking.count.mockResolvedValueOnce(0).mockResolvedValueOnce(40);
        await expect(svc.createBooking('test-club', 'vip_table', input({ groupSize: 4 }), null)).rejects.toMatchObject({ statusCode: 429 });
    });

    it('does not apply the site-wide cap to signed-in members', async () => {
        db.ClubBooking.count.mockResolvedValue(0);
        await svc.createBooking('test-club', 'guest_list', input(), 'u1');
        expect(db.ClubBooking.count).toHaveBeenCalledTimes(1);
        expect(db.ClubBooking.create).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'u1' }));
    });

    it('refuses past dates and dates more than six months ahead', async () => {
        await expect(svc.createBooking('test-club', 'guest_list', input({ visitDate: inDays(-1) }), null)).rejects.toMatchObject({ statusCode: 422 });
        await expect(svc.createBooking('test-club', 'guest_list', input({ visitDate: inDays(200) }), null)).rejects.toMatchObject({ statusCode: 422 });
    });
});

describe('listMyBookings', () => {
    beforeEach(() => db.ClubBooking.findAll.mockResolvedValue([]));

    it('adds requests sent before signing up when the email is confirmed', async () => {
        await svc.listMyBookings('u1', 'test@example.com');
        expect(db.ClubBooking.findAll.mock.calls[0][0].where[Op.or]).toEqual([{ user_id: 'u1' }, { user_id: null, email: 'test@example.com' }]);
    });

    it('shows only the member\'s own requests without a confirmed email', async () => {
        await svc.listMyBookings('u1', null);
        expect(db.ClubBooking.findAll.mock.calls[0][0].where).toEqual({ user_id: 'u1' });
    });
});

describe('booking controller', () => {
    const ctrl = require('../controller/nightlifeController');
    const call = async (handler, req) => {
        const res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis(), set: jest.fn(), setHeader: jest.fn() };
        let error;
        await handler({ params: { id: 'test-club' }, headers: {}, query: {}, ...req }, res, (e) => { error = e; });
        return { res, error };
    };

    it('saves nothing when the hidden field is filled (a bot)', async () => {
        const { res, error } = await call(ctrl.createGuestList, { body: { ...input(), website: 'http://spam' } });
        expect(error).toBeUndefined();
        expect(res.status).toHaveBeenCalledWith(201);
        expect(db.ClubBooking.create).not.toHaveBeenCalled();
    });

    it('accepts a real request with no account', async () => {
        const { res, error } = await call(ctrl.createGuestList, { body: { ...input(), website: '' } });
        expect(error).toBeUndefined();
        expect(res.status).toHaveBeenCalledWith(201);
        expect(db.ClubBooking.create).toHaveBeenCalledTimes(1);
    });
});

describe('verified email from the token', () => {
    const { decodeVerifiedEmailFromRequest } = require('../middleware/authMiddleware');
    // The helper only decodes (the token is verified earlier by auth-node), so an unsigned token is enough here.
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const req = (claims) => ({ headers: { authorization: `Bearer ${b64({ alg: 'none', typ: 'JWT' })}.${b64(claims)}.x` } });

    it('returns the email only when the account confirmed it', () => {
        expect(decodeVerifiedEmailFromRequest(req({ email: 'A@B.com', email_verified: true }))).toBe('a@b.com');
        expect(decodeVerifiedEmailFromRequest(req({ email: 'a@b.com', email_verified: false }))).toBeNull();
        expect(decodeVerifiedEmailFromRequest(req({ email: 'a@b.com' }))).toBeNull();
        expect(decodeVerifiedEmailFromRequest({ headers: {} })).toBeNull();
    });
});
