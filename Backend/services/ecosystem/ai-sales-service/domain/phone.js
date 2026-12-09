'use strict';

const fail = (error) => ({ ok: false, error });
const done = (e164) => ({ ok: true, e164 });

// Indian numbers are ten digits and never start with 0 or 1; mobiles start 6-9.
const indianInternational = (digits) => (/^91[2-9][0-9]{9}$/.test(digits) ? done(`+${digits}`) : fail('phone_invalid'));

/**
 * Turns what people type into a spreadsheet into E.164. National formats are only
 * understood for India (+91); any other country must be given in international form.
 */
function normalizePhone(input, defaultCallingCode = '91') {
    let raw = String(input ?? '').trim();
    if (!raw) return fail('phone_missing');

    // Excel turns long numbers into 9.19876E+11, which has already lost digits.
    if (/^[0-9.]+e\+?[0-9]+$/i.test(raw)) return fail('phone_lost_by_spreadsheet');

    raw = raw.replace(/^p:/i, '').replace(/\.0$/, '').replace(/[\s\-().]/g, '');
    if (raw.startsWith('00')) raw = `+${raw.slice(2)}`;
    if (!/^\+?[0-9]+$/.test(raw)) return fail('phone_invalid');

    if (raw.startsWith('+')) {
        const digits = raw.slice(1);
        if (digits.startsWith('91')) return indianInternational(digits);
        return /^[1-9][0-9]{7,14}$/.test(digits) ? done(raw) : fail('phone_invalid');
    }

    if (defaultCallingCode !== '91') return fail('phone_needs_country_code');

    const national = raw.length === 11 && raw.startsWith('0') ? raw.slice(1) : raw;
    if (/^[6-9][0-9]{9}$/.test(national)) return done(`+91${national}`);
    if (raw.length === 12 && /^91[6-9]/.test(raw)) return indianInternational(raw);
    return fail('phone_invalid');
}

module.exports = { normalizePhone };
