'use strict';

const REASON = {
    demo_workspace: 'Demo account',
    on_do_not_contact_list: 'On a do-not-contact list',
    lead_closed: 'The lead is closed',
    duplicate_not_reviewed: 'Possible duplicate waiting for review',
    duplicate_lead: 'Confirmed duplicate',
    no_consent: 'No consent on record',
    opted_out: 'Opted out',
    no_phone: 'No phone number',
    time_zone_unknown: 'Time zone not known for this number',
    quiet_hours: 'Outside calling hours',
    compliance_not_approved: 'Phone calls are not approved yet',
    on_preference_register: 'On the do-not-disturb register',
    preference_check_missing: 'No recent do-not-disturb check',
};

const reasons = (blockers) => blockers.map((b) => REASON[b] ?? b).join('; ');

// Used only until calls of this campaign have measured lengths of their own.
const ASSUMED_SECONDS = 120;

/** How long the rest would take with every line busy. An estimate, and said to be one. */
function estimate({ remaining, lines, averageSeconds }) {
    if (!remaining) return null;
    const seconds = averageSeconds ?? ASSUMED_SECONDS;
    return { minutes: Math.max(1, Math.ceil((remaining * seconds) / lines / 60)), secondsPerCall: Math.round(seconds), measured: averageSeconds !== null };
}

const { parseCsv } = require('./csv');

const quote = (value) => `"${String(value).replaceAll('"', '""')}"`;
const CONSENT_COLUMNS = ['consent_voice', 'consent_date', 'consent_source'];
const norm = (h) => h.trim().toLowerCase().replace(/\s+/g, '_');

/**
 * Applies a business's written declaration to a list: every person whose row says nothing about
 * calls is recorded as having agreed, on the date and for the reason the business gave. A row that
 * says "no" stays "no", and a row that carries its own consent is left exactly as it is.
 */
function declareConsent(csv, { source, date, by, filename }) {
    const { headers, rows } = parseCsv(csv);
    const keys = headers.map(norm);
    const add = CONSENT_COLUMNS.filter((c) => !keys.includes(c));
    const all = [...headers, ...add];
    const at = Object.fromEntries(CONSENT_COLUMNS.map((c) => [c, all.map(norm).indexOf(c)]));
    const words = `Declared by ${by} for the file ${filename}: ${source}`.slice(0, 190);
    const out = rows.map((row) => {
        const cells = [...row, ...add.map(() => '')];
        while (cells.length < all.length) cells.push('');
        const said = String(cells[at.consent_voice] ?? '').trim();
        if (said === '') {
            cells[at.consent_voice] = 'yes';
            if (!String(cells[at.consent_date]).trim()) cells[at.consent_date] = date;
            if (!String(cells[at.consent_source]).trim()) cells[at.consent_source] = words;
        }
        return cells;
    });
    return [all, ...out].map((r) => r.map(quote).join(',')).join('\r\n');
}

module.exports = { reasons, estimate, declareConsent, ASSUMED_SECONDS };
