'use strict';
// Turns weekly working hours into the actual moments a person can be booked.

const MINUTE = 60_000;

const formatters = new Map();
function parts(instant, timeZone) {
    if (!formatters.has(timeZone)) {
        formatters.set(timeZone, new Intl.DateTimeFormat('en-US', {
            timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
        }));
    }
    return Object.fromEntries(formatters.get(timeZone).formatToParts(instant).map((p) => [p.type, p.value]));
}

/** The calendar date, "2026-12-04", that a moment falls on in a time zone. */
function localDate(instant, timeZone) {
    const p = parts(instant, timeZone);
    return `${p.year}-${p.month}-${p.day}`;
}

const wallClock = (instant, timeZone) => {
    const p = parts(instant, timeZone);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
};

/**
 * The moment a clock in `timeZone` reads `minute` past midnight on `day`, or null when that
 * time does not exist there because the clocks jumped forward.
 */
function instantAt(day, minute, timeZone) {
    const wanted = Date.parse(`${day}T00:00:00Z`) + minute * MINUTE;
    let guess = wanted;
    for (let pass = 0; pass < 2; pass += 1) guess += wanted - wallClock(new Date(guess), timeZone);
    return wallClock(new Date(guess), timeZone) === wanted ? new Date(guess) : null;
}

const weekday = (day) => new Date(`${day}T00:00:00Z`).getUTCDay();

const addDays = (day, count) => new Date(Date.parse(`${day}T00:00:00Z`) + count * 86_400_000).toISOString().slice(0, 10);

/** Every slot of one day, whether or not anyone has taken it. */
function slotsOn({ hours, slotMinutes }, day, timeZone) {
    return hours.filter((h) => h.day === weekday(day))
        .sort((a, b) => a.start - b.start)
        .flatMap((range) => {
            const found = [];
            for (let minute = range.start; minute + slotMinutes <= range.end; minute += slotMinutes) {
                const startsAt = instantAt(day, minute, timeZone);
                if (startsAt) found.push({ startsAt, endsAt: new Date(startsAt.getTime() + slotMinutes * MINUTE) });
            }
            return found;
        });
}

const overlaps = (a, b) => a.startsAt < b.endsAt && b.startsAt < a.endsAt;

/** Slots still open: in the future, not on a day off, and not touching a booking. */
function freeSlots(calendar, day, timeZone, { taken = [], daysOff = [], now = new Date() } = {}) {
    if (daysOff.includes(day)) return [];
    return slotsOn(calendar, day, timeZone).filter((slot) => slot.startsAt > now && !taken.some((t) => overlaps(slot, t)));
}

/** Two working ranges on one weekday must not run into each other. */
const rangesClash = (hours) => hours.some((a, i) => hours.some((b, j) => j > i && a.day === b.day && a.start < b.end && b.start < a.end));

module.exports = { localDate, instantAt, addDays, slotsOn, freeSlots, rangesClash };
