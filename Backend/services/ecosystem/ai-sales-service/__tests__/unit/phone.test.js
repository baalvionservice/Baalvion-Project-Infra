'use strict';
const { normalizePhone } = require('../../domain/phone');

describe('normalizePhone', () => {
    test.each([
        ['9876543210'], ['09876543210'], ['919876543210'], ['+91 98765 43210'],
        ['0091-98765-43210'], ['p:+919876543210'], ['(98765) 43210'], ['9876543210.0'],
    ])('reads %s as the same Indian mobile', (input) => {
        expect(normalizePhone(input)).toEqual({ ok: true, e164: '+919876543210' });
    });

    test('keeps another country\'s international number', () => {
        expect(normalizePhone('+971 50 123 4567')).toEqual({ ok: true, e164: '+971501234567' });
    });

    test.each([
        ['', 'phone_missing'],
        ['12345', 'phone_invalid'],
        ['1234567890', 'phone_invalid'],
        ['98765abcde', 'phone_invalid'],
        ['+91 12345 67890', 'phone_invalid'],
        ['9.19877E+11', 'phone_lost_by_spreadsheet'],
    ])('refuses %j', (input, error) => {
        expect(normalizePhone(input)).toEqual({ ok: false, error });
    });

    test('does not guess a country outside India', () => {
        expect(normalizePhone('501234567', '971')).toEqual({ ok: false, error: 'phone_needs_country_code' });
    });
});
