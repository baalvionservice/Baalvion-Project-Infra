'use strict';
// Queue slots are wall-clock times in the workspace's zone; stored instants are UTC. Offsets are
// read from the zone for the date in question, so daylight saving is respected.

function offsetMs(timeZone, instant) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
        timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(instant).map((p) => [p.type, p.value]));
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - Math.floor(instant.getTime() / 1000) * 1000;
}

function zonedToUtc(timeZone, year, month, day, hour, minute) {
    const wall = Date.UTC(year, month, day, hour, minute);
    let instant = new Date(wall - offsetMs(timeZone, new Date(wall)));
    // Second pass for instants close to a daylight-saving change.
    instant = new Date(wall - offsetMs(timeZone, instant));
    return instant;
}

// The next `count` slot instants after `from`, soonest first.
function upcomingSlots(slots, timeZone, from, count) {
    const local = new Date(from.getTime() + offsetMs(timeZone, from));
    const out = [];
    for (let d = 0; out.length < count && d < 370; d += 1) {
        const day = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + d));
        const today = slots.filter((s) => s.day === day.getUTCDay()).sort((a, b) => a.time.localeCompare(b.time));
        for (const s of today) {
            const [h, m] = s.time.split(':').map(Number);
            const at = zonedToUtc(timeZone, day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), h, m);
            if (at > from && out.length < count) out.push(at);
        }
    }
    return out;
}

module.exports = { upcomingSlots, zonedToUtc };
