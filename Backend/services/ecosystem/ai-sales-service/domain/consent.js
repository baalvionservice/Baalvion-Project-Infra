'use strict';

const CHANNELS = ['voice', 'whatsapp', 'email', 'sms'];

// A clock a few minutes fast should not reject a form submitted just now.
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;

/**
 * Reads a consent date from a spreadsheet: ISO 8601, or day-first DD/MM/YYYY as written
 * in India. A date without a time means the start of that day in IST, so an opt-out
 * made later the same day still counts as the newer fact.
 */
function parseConsentDate(input) {
    const raw = String(input ?? '').trim();
    if (!raw) return null;

    let year; let month; let day;
    let match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (match) [, year, month, day] = match;
    else {
        match = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
        if (match) [, day, month, year] = match;
    }

    if (year) {
        const calendar = new Date(Date.UTC(+year, +month - 1, +day));
        if (calendar.getUTCMonth() !== +month - 1 || calendar.getUTCDate() !== +day) return null;
        const pad = (n) => String(n).padStart(2, '0');
        return new Date(`${year}-${pad(month)}-${pad(day)}T00:00:00+05:30`);
    }

    // A timestamp must say which time zone it is in.
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(raw)) return null;
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const isFuture = (date, now = new Date()) => date.getTime() > now.getTime() + FUTURE_TOLERANCE_MS;

/**
 * Where each channel stands. The newest fact wins; if a grant and a withdrawal carry the
 * same moment, the withdrawal wins. A channel with no record is `unknown`, never granted.
 */
function currentConsent(records) {
    const state = Object.fromEntries(CHANNELS.map((c) => [c, { status: 'unknown', capturedAt: null, source: null }]));
    const ordered = [...records].sort((a, b) => (
        new Date(a.captured_at) - new Date(b.captured_at)
        || Number(a.action === 'withdrawn') - Number(b.action === 'withdrawn')
    ));
    for (const r of ordered) state[r.channel] = { status: r.action, capturedAt: r.captured_at, source: r.source };
    return state;
}

module.exports = { CHANNELS, parseConsentDate, isFuture, currentConsent };
