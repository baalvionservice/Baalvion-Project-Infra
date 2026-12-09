'use strict';
const { estimate, toMicro, fromMicro } = require('../../domain/cost');

// Round numbers chosen for the arithmetic. They are not any provider's prices.
const rate = (component, amountPerMinute, extra = {}) => ({
    component, provider: 'Example', label: component, currency: 'INR', amountPerMinute, pulseSeconds: 60, verified: true, ...extra,
});
const full = [rate('telephony', '0.60'), rate('voice_agent', '3'), rate('language_model', '0.30'), rate('infrastructure', '0.10')];
const tier = { pricePerMinute: '6', pricePulseSeconds: 60 };

describe('one call', () => {
    test('adds the parts and reports the margin', () => {
        const result = estimate({ tier, rates: full, durationSeconds: 60 });
        expect(result).toMatchObject({
            cost: '4.00', revenue: '6.00', margin: '2.00', marginPercent: '33.3',
            costPerMinute: '4.00', breakEvenPerMinute: '4.00', timesTarget: '40.0', warnings: [],
        });
    });

    test('each side is billed in its own blocks', () => {
        const result = estimate({
            tier: { pricePerMinute: '6', pricePulseSeconds: 1 },
            rates: [rate('telephony', '0.60', { pulseSeconds: 30 })],
            durationSeconds: 31,
        });
        expect(result.components[0]).toMatchObject({ billedSeconds: 60, cost: '0.60' });
        expect(result.revenue).toBe('3.10');
    });

    test('converts dollars at the rate given, exactly', () => {
        const result = estimate({
            tier: { ...tier, usdInr: '90' },
            rates: [rate('voice_agent', '0.08', { currency: 'USD' })],
            durationSeconds: 60,
        });
        expect(result.cost).toBe('7.20');
        expect(result.margin).toBe('-1.20');
        expect(result.marginPercent).toBe('-20.0');
        expect(result.warnings).toContain('loses_money');
    });

    test('refuses a dollar rate without an exchange rate', () => {
        expect(() => estimate({ tier, rates: [rate('telephony', '1', { currency: 'USD' })], durationSeconds: 60 })).toThrow(/exchange/);
    });

    test('does not drift on small amounts', () => {
        const result = estimate({
            tier: { pricePerMinute: '0.1', pricePulseSeconds: 60 },
            rates: [rate('telephony', '0.1'), rate('infrastructure', '0.2')],
            durationSeconds: 180,
        });
        expect(result.cost).toBe('0.90');
        expect(fromMicro(toMicro('0.1') + toMicro('0.2'))).toBe('0.30');
    });

    test('says what is missing or unconfirmed', () => {
        const result = estimate({ tier, rates: [rate('speech_to_text', '1', { verified: false })], durationSeconds: 60 });
        expect(result.warnings).toEqual(['unverified_rates', 'no_telephony_rate', 'no_voice_rate', 'no_language_model_rate', 'no_infrastructure_rate']);
    });

    test('a free price has no margin percentage', () => {
        expect(estimate({ tier: { pricePerMinute: '0', pricePulseSeconds: 60 }, rates: full, durationSeconds: 60 }).marginPercent).toBeNull();
    });
});
