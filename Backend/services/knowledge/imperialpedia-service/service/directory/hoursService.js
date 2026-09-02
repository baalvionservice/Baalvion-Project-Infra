'use strict';

// Opening hours: storage shape in, display shape out.
//
// The rule that governs this whole module: NEVER INFER. A business with no hours rows is not
// closed — it is a business we were never told the hours of. Rendering "Closed" there would be
// the directory asserting something false about a real business, and it is the single most
// damaging thing a listing can do, because a visitor acts on it.
//
// Three states, kept distinct end to end:
//   unknown  -> no rows for that day. The page says hours are not published.
//   closed   -> an explicit is_closed row. The page says Closed.
//   open     -> one or more intervals. The page shows them.

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const ISO_DAYS = [1, 2, 3, 4, 5, 6, 7];

/** "09:00:00" -> "09:00". Seconds are noise on a public page. */
function formatTime(value) {
    if (!value) return null;
    const [h, m] = String(value).split(':');
    if (h === undefined || m === undefined) return String(value);
    return `${h.padStart(2, '0')}:${m}`;
}

/**
 * Splits stored rows into the regular weekly pattern and dated special hours.
 *
 * A row with valid_from/valid_to is an override for those dates (a holiday, a temporary
 * closure) and must not be mixed into the weekly table — showing "Closed" on the Monday row
 * because of one bank holiday would misstate every other Monday of the year.
 */
function partition(rows = []) {
    const regular = [];
    const special = [];
    for (const row of rows) {
        if (row.valid_from || row.valid_to) special.push(row);
        else regular.push(row);
    }
    return { regular, special };
}

/**
 * Builds the seven-day display structure.
 *
 * Every day is present in the output — a day with no data is returned as `state: 'unknown'`
 * rather than omitted, so the renderer shows a complete week instead of a ragged list that
 * makes missing days look like closed ones.
 */
function buildWeek(rows = []) {
    const { regular } = partition(rows);
    const byDay = new Map(ISO_DAYS.map((d) => [d, []]));
    for (const row of regular) {
        if (byDay.has(row.day_of_week)) byDay.get(row.day_of_week).push(row);
    }

    return ISO_DAYS.map((day) => {
        const dayRows = byDay.get(day);
        const base = { day, name: DAY_NAMES[day - 1] };

        if (dayRows.length === 0) return { ...base, state: 'unknown', intervals: [] };
        if (dayRows.some((r) => r.is_24h)) return { ...base, state: 'open_24h', intervals: [] };
        // An explicit closed row wins over nothing else being present for the day.
        if (dayRows.every((r) => r.is_closed)) return { ...base, state: 'closed', intervals: [] };

        const intervals = dayRows
            .filter((r) => !r.is_closed && r.opens_at && r.closes_at)
            .map((r) => ({
                opens: formatTime(r.opens_at),
                closes: formatTime(r.closes_at),
                // 22:00-02:00 is a legitimate overnight span, flagged so the renderer can
                // label it rather than presenting a range that reads as backwards.
                overnight: String(r.closes_at) < String(r.opens_at),
            }))
            .sort((a, b) => a.opens.localeCompare(b.opens));

        if (intervals.length === 0) return { ...base, state: 'unknown', intervals: [] };
        return { ...base, state: 'open', intervals };
    });
}

/**
 * Upcoming dated exceptions, soonest first.
 *
 * Past exceptions are dropped — a closure that ended last month is not information a visitor
 * needs, and showing it invites the reader to think it is current.
 */
function upcomingSpecial(rows = [], { today = new Date(), limit = 10 } = {}) {
    const cutoff = today.toISOString().slice(0, 10);
    const { special } = partition(rows);
    return special
        .filter((r) => !r.valid_to || String(r.valid_to) >= cutoff)
        .sort((a, b) => String(a.valid_from || '').localeCompare(String(b.valid_from || '')))
        .slice(0, limit)
        .map((r) => ({
            label: r.label || null,
            from: r.valid_from ? String(r.valid_from) : null,
            to: r.valid_to ? String(r.valid_to) : null,
            state: r.is_24h ? 'open_24h' : r.is_closed ? 'closed' : 'open',
            intervals: r.is_closed || r.is_24h || !r.opens_at
                ? []
                : [{ opens: formatTime(r.opens_at), closes: formatTime(r.closes_at) }],
        }));
}

/**
 * The complete hours payload for a profile.
 *
 * `hasHours` is what the frontend branches on. It is false when nothing is known, and the
 * section then disappears entirely rather than rendering an empty table or, worse, "Closed".
 *
 * `timezone` comes from the business's city, because the stored times are local wall-clock
 * times. Without it a reader in another country cannot interpret them correctly.
 */
function buildHoursPayload(rows = [], { timezone = null } = {}) {
    const week = buildWeek(rows);
    const known = week.filter((d) => d.state !== 'unknown');
    return {
        hasHours: known.length > 0,
        // Stated explicitly so the UI can say "partial" rather than implying the blank days
        // are closed.
        isComplete: known.length === ISO_DAYS.length,
        timezone,
        week,
        special: upcomingSpecial(rows),
    };
}

/**
 * Schema.org openingHoursSpecification — ONLY from real rows.
 *
 * Days we know nothing about produce no entry at all. Emitting a specification that implies
 * a business is closed on days we simply have no data for would be fabricated structured
 * data, which is both a policy violation and a lie about a real business.
 */
function toSchemaOrg(rows = []) {
    const week = buildWeek(rows);
    const spec = [];
    for (const day of week) {
        if (day.state === 'unknown') continue;
        if (day.state === 'closed') continue; // absence of an entry already means closed
        if (day.state === 'open_24h') {
            spec.push({
                '@type': 'OpeningHoursSpecification',
                dayOfWeek: `https://schema.org/${day.name}`,
                opens: '00:00', closes: '23:59',
            });
            continue;
        }
        for (const interval of day.intervals) {
            spec.push({
                '@type': 'OpeningHoursSpecification',
                dayOfWeek: `https://schema.org/${day.name}`,
                opens: interval.opens,
                closes: interval.closes,
            });
        }
    }
    return spec;
}

module.exports = {
    DAY_NAMES, ISO_DAYS,
    formatTime, partition, buildWeek, upcomingSpecial, buildHoursPayload, toSchemaOrg,
};
