'use strict';
// All supported currencies have two decimal places.

/** "1234.5" -> 123450. Returns null for anything that is not a plain amount. */
const toMinor = (value) => {
    const match = /^(-)?(\d{1,11})(?:\.(\d{1,2}))?$/.exec(String(value).trim());
    if (!match) return null;
    const minor = Number(match[2]) * 100 + Number((match[3] || '').padEnd(2, '0'));
    return match[1] ? -minor : minor;
};

/** Splits a gross amount by a commission in basis points; the two parts always add back to gross. */
const split = (grossMinor, bps) => {
    const commission = Math.sign(grossMinor) * Math.round((Math.abs(grossMinor) * bps) / 10000);
    return { commission_minor: commission, net_minor: grossMinor - commission };
};

module.exports = { toMinor, split };
