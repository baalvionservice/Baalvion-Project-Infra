'use strict';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MINUTE = 60_000;
const MAX_BACKOFF_MINUTES = 72 * 60;

const formatters = new Map();
function formatter(timeZone) {
    if (!formatters.has(timeZone)) {
        formatters.set(timeZone, new Intl.DateTimeFormat('en-US', {
            timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
        }));
    }
    return formatters.get(timeZone);
}

function isTimeZone(value) {
    try {
        formatter(value);
        return true;
    } catch {
        return false;
    }
}

/** Whether `date` falls inside the allowed calling hours on the person's own clock. */
function isOpen(date, { timeZone, startMinute, endMinute, days }) {
    const parts = Object.fromEntries(formatter(timeZone).formatToParts(date).map((p) => [p.type, p.value]));
    const minute = Number(parts.hour) * 60 + Number(parts.minute);
    return days.includes(WEEKDAYS.indexOf(parts.weekday)) && minute >= startMinute && minute < endMinute;
}

/** The first moment at or after `from` when contact is allowed. */
function nextOpen(from, window) {
    if (isOpen(from, window)) return from;
    // A window is at least an hour, so quarter-hour steps cannot jump over one.
    const step = 15 * MINUTE;
    let probe = Math.ceil(from.getTime() / MINUTE) * MINUTE;
    const limit = probe + 9 * 24 * 60 * MINUTE;
    while (probe < limit) {
        if (isOpen(new Date(probe), window)) {
            while (probe - MINUTE > from.getTime() && isOpen(new Date(probe - MINUTE), window)) probe -= MINUTE;
            return new Date(probe);
        }
        probe += step;
    }
    throw new Error('No contact window in the coming week');
}

/** Wait doubles after each unanswered attempt: base, 2x, 4x ... capped at three days. */
const backoffMinutes = (attempt, baseMinutes) => Math.min(baseMinutes * 2 ** (attempt - 1), MAX_BACKOFF_MINUTES);

module.exports = { isOpen, nextOpen, isTimeZone, backoffMinutes };
