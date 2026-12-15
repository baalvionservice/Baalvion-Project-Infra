'use strict';
jest.mock('../models', () => ({}));
jest.mock('../service/channelRazorpay', () => ({}));
jest.mock('../service/notifyEvents', () => ({}));
jest.mock('../service/profileService', () => ({ tiersOf: jest.fn() }));
const { percentForLevels, split, COMMISSION_PERCENT } = require('../service/channelOrderService');

describe('commission on channel sales', () => {
    test('10% without a paid level', () => {
        expect(percentForLevels([])).toBe(10);
        expect(percentForLevels(undefined)).toBe(10);
        expect(percentForLevels(['some-free-community'])).toBe(10);
    });
    test('10, 7, 5 and 3 percent by level', () => {
        expect(percentForLevels(['marketplace-access'])).toBe(10);
        expect(percentForLevels(['global-elite'])).toBe(7);
        expect(percentForLevels(['vip-access'])).toBe(5);
        expect(percentForLevels(['exclusive-member'])).toBe(3);
    });
    test('a seller with several levels gets the lowest rate', () => {
        expect(percentForLevels(['marketplace-access', 'vip-access'])).toBe(5);
        expect(percentForLevels(['exclusive-member', 'global-elite', 'marketplace-access'])).toBe(3);
    });
    test('split keeps the rate it is given, amounts in paise', () => {
        expect(split(1000)).toEqual({ amount: 100000, commission: 10000, sellerAmount: 90000 });
        expect(split(1000, 3)).toEqual({ amount: 100000, commission: 3000, sellerAmount: 97000 });
        expect(split(999, 7)).toEqual({ amount: 99900, commission: 6993, sellerAmount: 92907 });
        expect(COMMISSION_PERCENT).toBe(10);
    });
});
