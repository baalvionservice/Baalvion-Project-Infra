'use strict';
const { isOpen, nextOpen, backoffMinutes, isTimeZone } = require('../../domain/contactWindow');
const { settledStage, canMove, STAGES } = require('../../domain/stages');
const { evaluate } = require('../../domain/gate');
const { currentConsent } = require('../../domain/consent');

const india = { timeZone: 'Asia/Kolkata', startMinute: 600, endMinute: 1140, days: [1, 2, 3, 4, 5, 6] };
// 2026-12-09 is a Wednesday. IST is UTC+05:30.
const at = (ist, day = '09') => new Date(`2026-12-${day}T${ist}:00+05:30`);

describe('calling hours', () => {
    test.each([['09:59', false], ['10:00', true], ['18:59', true], ['19:00', false]])('at %s IST open is %s', (time, open) => {
        expect(isOpen(at(time), india)).toBe(open);
    });

    test('is closed on a day off', () => {
        expect(isOpen(at('12:00', '13'), india)).toBe(false);
    });

    test('waits until the window opens, to the minute', () => {
        expect(nextOpen(at('07:13'), india)).toEqual(at('10:00'));
        expect(nextOpen(at('21:00'), india)).toEqual(at('10:00', '10'));
        expect(nextOpen(at('19:30', '12'), india)).toEqual(at('10:00', '14'));
    });

    test('follows the person\'s clock across a daylight-saving change', () => {
        const london = { ...india, timeZone: 'Europe/London', days: [0, 1, 2, 3, 4, 5, 6] };
        expect(nextOpen(new Date('2026-03-28T23:00:00Z'), london)).toEqual(new Date('2026-03-29T09:00:00Z'));
    });

    test('knows a real time zone from a made-up one', () => {
        expect(isTimeZone('Asia/Dubai')).toBe(true);
        expect(isTimeZone('Mars/Base')).toBe(false);
    });

    test('doubles the wait and caps it at three days', () => {
        expect([1, 2, 3, 10].map((n) => backoffMinutes(n, 60))).toEqual([60, 120, 240, 4320]);
    });
});

const consentOf = (...facts) => currentConsent(facts.map(([channel, action], i) => ({
    channel, action, captured_at: new Date(2026, 0, i + 1), source: 's',
})));

describe('stages', () => {
    const settle = (stage, facts = [], extra = {}) => settledStage({ stage, consent: consentOf(...facts), ...extra });

    test.each([
        ['new', [], 'consent_pending'],
        ['new', [['voice', 'granted']], 'eligible'],
        ['consent_pending', [['voice', 'withdrawn']], 'do_not_contact'],
        ['queued', [['voice', 'withdrawn'], ['email', 'granted']], 'queued'],
        ['do_not_contact', [['voice', 'granted']], 'eligible'],
        ['qualified', [['voice', 'granted']], 'qualified'],
        ['qualified', [['voice', 'withdrawn']], 'do_not_contact'],
        ['won', [['voice', 'withdrawn']], 'won'],
    ])('%s with %j settles on %s', (stage, facts, expected) => {
        expect(settle(stage, facts)).toBe(expected);
    });

    test('the do-not-contact list beats consent', () => {
        expect(settle('eligible', [['voice', 'granted']], { suppressed: true })).toBe('do_not_contact');
    });

    test('nobody can be moved by hand into or out of contacting or do-not-contact', () => {
        for (const stage of STAGES) {
            expect(canMove(stage, 'contacting')).toBe(false);
            expect(canMove(stage, 'do_not_contact')).toBe(false);
            expect(canMove('contacting', stage)).toBe(false);
            expect(canMove('do_not_contact', stage)).toBe(false);
        }
    });
});

describe('contact gate', () => {
    const workspace = {
        isDemo: false, defaultCallingCode: '91', timezone: 'Asia/Kolkata',
        contactStartMinute: 600, contactEndMinute: 1140, contactDays: [1, 2, 3, 4, 5, 6],
    };
    const lead = { stage: 'eligible', phone: '+919876543210', email: null };
    const ask = (over = {}) => evaluate({
        workspace, lead, channel: 'voice', consent: consentOf(['voice', 'granted']), suppressed: false,
        compliance: { approved: true, preference: 'ok' }, now: at('12:00'), ...over,
    });

    test('allows a consented lead in calling hours', () => {
        expect(ask()).toEqual({ allowed: true, blockers: [], nextAllowedAt: null });
    });

    test('reports every reason at once', () => {
        const verdict = ask({
            workspace: { ...workspace, isDemo: true }, suppressed: true, consent: consentOf(), now: at('23:00'),
            lead: { ...lead, duplicateReview: 'pending' },
        });
        expect(verdict.blockers).toEqual(['demo_workspace', 'on_do_not_contact_list', 'duplicate_not_reviewed', 'no_consent', 'quiet_hours']);
        expect(verdict.nextAllowedAt).toEqual(at('10:00', '10'));
    });

    test('refuses a phone call without compliance approval, including when nothing is known', () => {
        expect(ask({ compliance: undefined }).blockers).toEqual(['compliance_not_approved']);
        expect(ask({ compliance: { approved: false, preference: 'ok' } }).allowed).toBe(false);
        expect(ask({ compliance: { approved: true, preference: 'blocked' } }).blockers).toEqual(['on_preference_register']);
        expect(ask({ compliance: { approved: true, preference: 'missing' } }).blockers).toEqual(['preference_check_missing']);
    });

    test('consent for one channel is not consent for another', () => {
        expect(ask({ channel: 'whatsapp' }).blockers).toEqual(['no_consent']);
    });

    test('will not guess the time for a foreign number', () => {
        const abroad = { ...lead, phone: '+971501234567' };
        expect(ask({ lead: abroad }).blockers).toEqual(['time_zone_unknown']);
        expect(ask({ lead: { ...abroad, timezone: 'Asia/Dubai' } }).allowed).toBe(true);
    });
});
