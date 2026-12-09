'use strict';
// Amounts are whole minor units. How many decimals a currency has comes from service/currencies.js:
// "1234.5" USD -> 123450 cents, "1234" JPY -> 1234 yen. Without a currency, two decimals are assumed.
const { digitsOf } = require('./currencies');

/** A typed amount in minor units, or null for anything that is not a plain amount with at most the currency's decimals. */
const toMinor = (value, currency) => {
    const digits = currency ? digitsOf(currency) : 2;
    const match = /^(-)?(\d{1,13})(?:\.(\d+))?$/.exec(String(value).trim());
    if (!match) return null;
    const fraction = match[3] || '';
    if (fraction.length > digits || (digits === 0 && match[3] !== undefined)) return null;
    const minor = Number(match[2]) * 10 ** digits + Number(fraction.padEnd(digits, '0') || 0);
    // Past this, whole minor units are no longer exact in JavaScript numbers.
    if (!Number.isSafeInteger(minor)) return null;
    return match[1] ? -minor : minor;
};

/** Whether a fee or budget typed as a number fits the currency's decimals (no 1500.50 yen). */
const fitsCurrency = (amount, currency) => {
    const digits = digitsOf(currency);
    return Math.abs(Math.round(amount * 10 ** digits) - amount * 10 ** digits) < 1e-6;
};

/** Splits a gross amount by a commission in basis points; the two parts always add back to gross. */
const split = (grossMinor, bps) => {
    const commission = Math.sign(grossMinor) * Math.round((Math.abs(grossMinor) * bps) / 10000);
    return { commission_minor: commission, net_minor: grossMinor - commission };
};

module.exports = { toMinor, fitsCurrency, split };
