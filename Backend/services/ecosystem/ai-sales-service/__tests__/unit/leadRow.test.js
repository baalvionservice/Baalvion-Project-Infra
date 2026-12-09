'use strict';
const { resolveColumns, readRow } = require('../../domain/leadRow');
const { currentConsent, parseConsentDate } = require('../../domain/consent');

const now = new Date('2026-06-15T12:00:00Z');
const read = (record) => {
    const headers = Object.keys(record);
    const { columns } = resolveColumns(headers);
    return readRow(Object.values(record), columns, { defaultCallingCode: '91', now });
};

describe('resolveColumns', () => {
    test('recognises common headings and honours an explicit mapping', () => {
        expect(resolveColumns(['Full Name', 'Mobile Number']).columns).toEqual({ fullName: 0, phone: 1 });
        expect(resolveColumns(['Cell'], { phone: 'cell' }).columns).toEqual({ phone: 0 });
    });

    test('needs a way to reach the person', () => {
        expect(resolveColumns(['name']).problems).toHaveLength(1);
        expect(resolveColumns(['phone'], { email: 'missing' }).problems).toHaveLength(1);
    });
});

describe('readRow', () => {
    test('rejects a row nobody can be reached on, and says why', () => {
        expect(read({ phone: '123', email: 'nope' }).errors)
            .toEqual(['no_usable_phone_or_email', 'phone_invalid', 'email_invalid']);
    });

    test('a bad phone with a good email is kept with a warning', () => {
        const row = read({ phone: '123', email: 'A@Example.com' });
        expect(row.errors).toEqual([]);
        expect(row.lead.email).toBe('a@example.com');
        expect(row.warnings).toEqual(['phone_invalid']);
    });

    test('never infers consent from a row that says nothing', () => {
        expect(read({ phone: '9876543210' }).consents).toEqual([]);
    });

    test.each([
        [{ consent_voice: 'yes' }],
        [{ consent_voice: 'yes', consent_date: '2026-05-01' }],
        [{ consent_voice: 'yes', consent_source: 'site form' }],
        [{ consent_voice: 'yes', consent_date: '2027-01-01', consent_source: 'site form' }],
        [{ consent_voice: 'yes', consent_date: '31/02/2026', consent_source: 'site form' }],
    ])('ignores an unevidenced grant %j', (extra) => {
        const row = read({ phone: '9876543210', ...extra });
        expect(row.consents).toEqual([]);
        expect(row.warnings).toContain('consent_voice_ignored_needs_date_and_source');
    });

    test('records an evidenced grant per channel', () => {
        const row = read({
            phone: '9876543210', consent_voice: 'Yes', consent_whatsapp: 'maybe',
            consent_date: '01/05/2026', consent_source: 'site form',
        });
        expect(row.consents).toEqual([{
            channel: 'voice', action: 'granted', source: 'site form', capturedAt: new Date('2026-04-30T18:30:00Z'),
        }]);
        expect(row.warnings).toEqual(['consent_whatsapp_not_understood']);
    });

    test('honours an opt-out even without a date', () => {
        expect(read({ phone: '9876543210', consent_sms: 'no' }).consents)
            .toEqual([{ channel: 'sms', action: 'withdrawn', source: 'csv import', capturedAt: now }]);
    });
});

describe('consent state', () => {
    const fact = (action, at) => ({ channel: 'voice', action, captured_at: new Date(at), source: 's' });

    test('is unknown without records', () => {
        expect(currentConsent([]).voice.status).toBe('unknown');
    });

    test('follows the newest fact, whatever order records arrive in', () => {
        const state = currentConsent([fact('withdrawn', '2026-03-01'), fact('granted', '2026-01-01')]);
        expect(state.voice.status).toBe('withdrawn');
    });

    test('prefers the withdrawal when both carry the same moment', () => {
        const state = currentConsent([fact('withdrawn', '2026-03-01'), fact('granted', '2026-03-01')]);
        expect(state.voice.status).toBe('withdrawn');
    });

    test('refuses a timestamp with no time zone', () => {
        expect(parseConsentDate('2026-05-01T10:00:00')).toBeNull();
    });
});
