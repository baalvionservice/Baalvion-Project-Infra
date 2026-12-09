'use strict';
// Cost and margin of one call. Money is held in whole millionths of a rupee, as BigInt:
// per-minute rates are a few paise, and floating point would drift across many calls.

const MICRO = 1_000_000n;
// The long-term goal from the business plan. Shown for comparison, never used as a price.
const TARGET_PER_MINUTE = '0.10';

/** "12.5" -> 12500000n. Up to six decimal places. */
function toMicro(value) {
    const match = /^(\d{1,12})(?:\.(\d{1,6}))?$/.exec(String(value));
    if (!match) throw new Error(`not a money amount: ${value}`);
    return BigInt(match[1]) * MICRO + BigInt((match[2] || '').padEnd(6, '0'));
}

function fromMicro(amount) {
    const sign = amount < 0n ? '-' : '';
    const n = amount < 0n ? -amount : amount;
    const fraction = String(n % MICRO).padStart(6, '0').replace(/0{1,4}$/, '');
    return `${sign}${n / MICRO}.${fraction}`;
}

const divide = (numerator, denominator) => (numerator * 2n + denominator) / (denominator * 2n);
const billed = (duration, pulse) => Math.ceil(duration / pulse) * pulse;

/** One decimal place, from exact integers. */
const ratio = (numerator, denominator) => {
    const negative = numerator < 0n;
    const tenths = divide((negative ? -numerator : numerator) * 10n, denominator);
    return `${negative && tenths ? '-' : ''}${tenths / 10n}.${tenths % 10n}`;
};

function warningsFor(rates, revenue, cost) {
    const has = (c) => rates.some((r) => r.component === c);
    const warnings = [];
    if (rates.some((r) => !r.verified)) warnings.push('unverified_rates');
    if (rates.some((r) => r.retired)) warnings.push('retired_rates');
    if (!has('telephony')) warnings.push('no_telephony_rate');
    if (!has('voice_agent') && !(has('speech_to_text') && has('text_to_speech'))) warnings.push('no_voice_rate');
    if (!has('language_model')) warnings.push('no_language_model_rate');
    if (!has('infrastructure')) warnings.push('no_infrastructure_rate');
    if (revenue < cost) warnings.push('loses_money');
    return warnings;
}

function estimate({ tier, rates, durationSeconds }) {
    if (!Number.isInteger(durationSeconds) || durationSeconds < 1) throw new Error('duration must be whole seconds');
    const components = rates.map((rate) => {
        if (rate.currency === 'USD' && !tier.usdInr) throw new Error('a dollar rate needs an exchange rate');
        const fx = rate.currency === 'USD' ? toMicro(tier.usdInr) : MICRO;
        const seconds = billed(durationSeconds, rate.pulseSeconds);
        const cost = divide(toMicro(rate.amountPerMinute) * fx * BigInt(seconds), 60n * MICRO);
        return { component: rate.component, provider: rate.provider, label: rate.label, billedSeconds: seconds, cost };
    });
    const cost = components.reduce((sum, c) => sum + c.cost, 0n);
    const soldSeconds = billed(durationSeconds, tier.pricePulseSeconds);
    const revenue = divide(toMicro(tier.pricePerMinute) * BigInt(soldSeconds), 60n);
    const margin = revenue - cost;
    const perMinute = divide(cost * 60n, BigInt(durationSeconds));
    return {
        durationSeconds,
        billedSeconds: soldSeconds,
        components: components.map((c) => ({ ...c, cost: fromMicro(c.cost) })),
        cost: fromMicro(cost),
        revenue: fromMicro(revenue),
        margin: fromMicro(margin),
        marginPercent: revenue ? ratio(margin * 100n, revenue) : null,
        costPerMinute: fromMicro(perMinute),
        // The price per minute at which this call would neither earn nor lose, rounded up.
        breakEvenPerMinute: fromMicro((cost * 60n + BigInt(soldSeconds) - 1n) / BigInt(soldSeconds)),
        targetPerMinute: TARGET_PER_MINUTE,
        timesTarget: ratio(perMinute, toMicro(TARGET_PER_MINUTE)),
        warnings: warningsFor(rates, revenue, cost),
    };
}

module.exports = { estimate, toMicro, fromMicro, TARGET_PER_MINUTE };
