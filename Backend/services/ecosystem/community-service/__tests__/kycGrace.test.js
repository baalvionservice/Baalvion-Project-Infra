const { evaluate } = require('../utils/kycWindow');

describe('the 7 day identity check', () => {
    const now = Date.parse('2026-10-12T00:00:00Z');
    const day = 86400000;
    test('a new member has days left', () => {
        expect(evaluate({ now, deadlineAt: now + 7 * day, rowState: 'open', kycStatus: null })).toEqual({ state: 'open', daysLeft: 7 });
        expect(evaluate({ now, deadlineAt: now + 1000, rowState: 'open', kycStatus: null })).toEqual({ state: 'open', daysLeft: 1 });
    });
    test('the deadline passing blocks, and a blocked row stays blocked', () => {
        expect(evaluate({ now, deadlineAt: now - 1, rowState: 'open', kycStatus: null }).state).toBe('blocked');
        expect(evaluate({ now, deadlineAt: now + 5 * day, rowState: 'blocked', kycStatus: null }).state).toBe('blocked');
        expect(evaluate({ now, deadlineAt: now - day, rowState: 'open', kycStatus: 'rejected' }).state).toBe('blocked');
    });
    test('approved or submitted identity checks are never blocked, and staff are exempt', () => {
        expect(evaluate({ now, deadlineAt: now - day, rowState: 'blocked', kycStatus: 'approved' }).state).toBe('verified');
        expect(evaluate({ now, deadlineAt: now - day, rowState: 'blocked', kycStatus: 'submitted' }).state).toBe('under_review');
        expect(evaluate({ now, deadlineAt: now - day, rowState: 'blocked', kycStatus: null, exempt: true }).state).toBe('exempt');
    });
});

describe('a longer verification period', () => {
    const { extension, DAY } = require('../utils/kycWindow');
    const now = Date.now();
    const clock = (age, extra) => ({ started_at: new Date(now - age * DAY), deadline_at: new Date(now - (age - 7) * DAY), renewals: 0, ...extra });
    it('reopens a member locked under the old 7 days', () => {
        const out = extension(clock(20), 90, now);
        expect(out.state).toBe('open');
        expect(out.deadline_at.getTime()).toBe(now + 70 * DAY);
    });
    it('leaves alone a member past 90 days, a reopened clock and one already on 90 days', () => {
        expect(extension(clock(100), 90, now)).toBeNull();
        expect(extension(clock(20, { renewals: 1 }), 90, now)).toBeNull();
        expect(extension({ started_at: new Date(now), deadline_at: new Date(now + 90 * DAY), renewals: 0 }, 90, now)).toBeNull();
    });
});
