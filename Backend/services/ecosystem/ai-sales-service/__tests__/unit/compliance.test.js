'use strict';
process.env.AI_SALES_DATA_KEY = 'a'.repeat(64);
const rules = require('../../domain/compliance');
const { details } = require('../../testing/approve');
const secrets = require('../../utils/secrets');

describe('what a submission needs', () => {
    test('a complete declaration has nothing missing', () => {
        expect(rules.missingForSubmission(details, true)).toEqual([]);
    });

    test('names every gap, including a missing PAN', () => {
        const missing = rules.missingForSubmission({ useCases: [] }, false);
        expect(missing).toEqual(expect.arrayContaining(['Legal company name', 'Calling use cases', 'PAN']));
    });

    test('each declared kind of call needs a script', () => {
        expect(rules.missingForSubmission({ ...details, useCases: ['promotional', 'service'] }, true))
            .toEqual(['A script for service calls']);
    });

    test('telecom registration numbers are not demanded from everyone', () => {
        expect(Object.keys(rules.REQUIRED)).not.toContain('principalEntityId');
    });
});

describe('when an approval holds', () => {
    const approved = { status: 'approved', validUntil: '2026-12-09' };

    test('lasts to the end of its last day on the workspace clock', () => {
        expect(rules.isLive(approved, 'Asia/Kolkata', new Date('2026-12-09T23:59:00+05:30'))).toBe(true);
        expect(rules.isLive(approved, 'Asia/Kolkata', new Date('2026-12-10T00:01:00+05:30'))).toBe(false);
    });

    test('nothing but "approved" counts', () => {
        for (const status of ['not_submitted', 'documents_pending', 'under_review', 'rejected', 'suspended']) {
            expect(rules.isLive({ status }, 'Asia/Kolkata', new Date())).toBe(false);
        }
        expect(rules.isLive(undefined, 'Asia/Kolkata', new Date())).toBe(false);
    });

    test('editing withdraws it, but does not lift a suspension', () => {
        expect(rules.statusAfterEdit('approved')).toBe('not_submitted');
        expect(rules.statusAfterEdit('under_review')).toBe('not_submitted');
        expect(rules.statusAfterEdit('suspended')).toBe('suspended');
    });
});

describe('preference register', () => {
    const now = new Date('2026-12-09T12:00:00Z');
    const strict = { requiresPreferenceCheck: true, preferenceCheckDays: 7 };
    const daysAgo = (n) => new Date(now - n * 86_400_000);

    test('needs a recent clear result when the approval asks for one', () => {
        expect(rules.preferenceState(strict, undefined, now)).toBe('missing');
        expect(rules.preferenceState(strict, { result: 'clear', checkedAt: daysAgo(6) }, now)).toBe('ok');
        expect(rules.preferenceState(strict, { result: 'clear', checkedAt: daysAgo(8) }, now)).toBe('missing');
    });

    test('a block does not wear off', () => {
        expect(rules.preferenceState(strict, { result: 'blocked', checkedAt: daysAgo(400) }, now)).toBe('blocked');
        expect(rules.preferenceState({}, { result: 'blocked', checkedAt: daysAgo(1) }, now)).toBe('blocked');
    });
});

describe('stored company numbers', () => {
    test('open only for the record they were written for', () => {
        const stored = secrets.encrypt('ABCDE1234F', 'pan:one');
        expect(stored).not.toContain('ABCDE1234F');
        expect(secrets.decrypt(stored, 'pan:one')).toBe('ABCDE1234F');
        expect(() => secrets.decrypt(stored, 'pan:two')).toThrow();
    });
});
