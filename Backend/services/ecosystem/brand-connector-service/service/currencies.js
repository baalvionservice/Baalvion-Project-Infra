'use strict';
// Currencies we record earnings, receipts, briefs and payouts in, with ISO 4217 decimal places.
// Amounts are stored as whole minor units: cents for USD, paise for INR, whole yen for JPY.
// Adding a currency here makes it available everywhere at once (the screens fetch this list).
// Three-decimal currencies (KWD, BHD, OMR, JOD, TND) are left out on purpose: brief fees are stored
// with two decimals, so they would lose their last digit.
const DIGITS = {
    // Two decimal places
    USD: 2, EUR: 2, GBP: 2, INR: 2, CAD: 2, AUD: 2, NZD: 2, SGD: 2, HKD: 2, AED: 2, SAR: 2, QAR: 2, CHF: 2,
    SEK: 2, NOK: 2, DKK: 2, PLN: 2, CZK: 2, HUF: 2, RON: 2, BRL: 2, MXN: 2, ARS: 2, COP: 2, PEN: 2, PHP: 2,
    IDR: 2, MYR: 2, THB: 2, TWD: 2, CNY: 2, PKR: 2, BDT: 2, LKR: 2, NPR: 2, NGN: 2, GHS: 2, KES: 2, TZS: 2,
    ZAR: 2, EGP: 2, MAD: 2, TRY: 2, UAH: 2, ILS: 2,
    // No decimal places
    JPY: 0, KRW: 0, VND: 0, CLP: 0, UGX: 0, XOF: 0, XAF: 0, PYG: 0, ISK: 0,
};

const CURRENCIES = Object.keys(DIGITS);
const isCurrency = (code) => Object.prototype.hasOwnProperty.call(DIGITS, code);
/** Decimal places of a currency; 2 for anything unknown, as amounts recorded before this list were. */
const digitsOf = (code) => (isCurrency(code) ? DIGITS[code] : 2);

module.exports = { DIGITS, CURRENCIES, isCurrency, digitsOf };
