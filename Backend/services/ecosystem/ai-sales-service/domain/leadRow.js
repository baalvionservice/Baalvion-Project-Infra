'use strict';
const { normalizePhone } = require('./phone');
const { CHANNELS, parseConsentDate, isFuture } = require('./consent');

const ALIASES = {
    fullName: ['name', 'full_name', 'full name', 'lead name', 'customer name'],
    phone: ['phone', 'phone_number', 'phone number', 'mobile', 'mobile number', 'contact number', 'contact'],
    email: ['email', 'email_address', 'email address', 'e-mail'],
    source: ['source', 'lead source', 'lead_source', 'platform'],
    notes: ['notes', 'note', 'remarks', 'comments'],
    consentDate: ['consent_date', 'consent date'],
    consentSource: ['consent_source', 'consent source'],
    ...Object.fromEntries(CHANNELS.map((c) => [`consent_${c}`, [`consent_${c}`, `consent ${c}`]])),
};

const FIELDS = Object.keys(ALIASES);
const LIMITS = { fullName: 160, source: 120, notes: 2000, consentSource: 200 };
const YES = ['yes', 'y', 'true', '1', 'granted', 'opted in'];
const NO = ['no', 'n', 'false', '0', 'withdrawn', 'opted out'];

const key = (header) => header.trim().toLowerCase();

/**
 * Works out which column holds which field. `mapping` ({ phone: 'Cell' }) overrides the
 * guess for files with unusual headings.
 */
function resolveColumns(headers, mapping = {}) {
    const columns = {};
    const problems = [];
    const lower = headers.map(key);
    for (const field of FIELDS) {
        if (mapping[field]) {
            const index = lower.indexOf(key(mapping[field]));
            if (index === -1) problems.push(`The file has no column called "${mapping[field]}".`);
            else columns[field] = index;
            continue;
        }
        const index = lower.findIndex((h) => ALIASES[field].includes(h));
        if (index !== -1) columns[field] = index;
    }
    if (columns.phone === undefined && columns.email === undefined) {
        problems.push('The file needs a phone or email column.');
    }
    return { columns, problems };
}

const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>".]{2,}$/;

function normalizeEmail(input) {
    const value = String(input ?? '').trim().toLowerCase();
    return value.length <= 254 && EMAIL.test(value) ? value : null;
}

/**
 * One spreadsheet row to a lead and the consent it actually evidences. A contact is only
 * recorded as having agreed when the row says so AND says when and where.
 */
function readRow(values, columns, { defaultCallingCode, now = new Date() }) {
    const cell = (field) => (columns[field] === undefined ? '' : String(values[columns[field]] ?? '').trim());
    const errors = [];
    const warnings = [];

    const text = (field) => {
        const value = cell(field);
        if (value.length <= LIMITS[field]) return value || null;
        warnings.push(`${field}_shortened`);
        return value.slice(0, LIMITS[field]);
    };

    let phone = null;
    if (cell('phone')) {
        const result = normalizePhone(cell('phone'), defaultCallingCode);
        if (result.ok) phone = result.e164;
        else warnings.push(result.error);
    }
    let email = null;
    if (cell('email')) {
        email = normalizeEmail(cell('email'));
        if (!email) warnings.push('email_invalid');
    }
    if (!phone && !email) errors.push('no_usable_phone_or_email', ...warnings.splice(0));

    const lead = { fullName: text('fullName'), phone, email, source: text('source'), notes: text('notes') };

    const consents = [];
    const consentSource = text('consentSource');
    for (const channel of CHANNELS) {
        const answer = cell(`consent_${channel}`).toLowerCase();
        if (!answer) continue;
        if (!YES.includes(answer) && !NO.includes(answer)) {
            warnings.push(`consent_${channel}_not_understood`);
            continue;
        }
        const action = YES.includes(answer) ? 'granted' : 'withdrawn';
        let capturedAt = parseConsentDate(cell('consentDate'));
        if (capturedAt && isFuture(capturedAt, now)) capturedAt = null;

        if (action === 'granted' && (!capturedAt || !consentSource)) {
            warnings.push(`consent_${channel}_ignored_needs_date_and_source`);
            continue;
        }
        // An opt-out is honoured even when the file cannot say when it happened.
        consents.push({ channel, action, capturedAt: capturedAt || now, source: consentSource || 'csv import' });
    }

    return { errors, warnings, lead, consents };
}

module.exports = { resolveColumns, readRow, normalizeEmail, FIELDS };
