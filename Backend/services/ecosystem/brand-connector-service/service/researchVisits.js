'use strict';
// Visit streak: the number of days in a row a signed-in person opened the site, counted in UTC days. One row per person per day, kept 90 days.
const { Op } = require('sequelize');
const db = require('../models');

const DAY = 86_400_000;
const KEEP_DAYS = 90;
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Today's visit is recorded once; calling again the same day changes nothing. */
const record = async (userId, now = Date.now()) => {
    await db.MediaResearchVisit.findOrCreate({ where: { user_id: userId, day: dayOf(now) }, defaults: { user_id: userId, day: dayOf(now) } });
};

/** A streak survives until the end of the day after the last visit, so someone who has not opened the site yet today still sees yesterday's count. */
const streak = async (userId, now = Date.now()) => {
    const rows = await db.MediaResearchVisit.findAll({ where: { user_id: userId, day: { [Op.gte]: dayOf(now - (KEEP_DAYS - 1) * DAY) } }, attributes: ['day'], raw: true });
    const seen = new Set(rows.map((r) => String(r.day).slice(0, 10)));
    const today = seen.has(dayOf(now));
    let current = 0;
    for (let i = today ? 0 : 1; seen.has(dayOf(now - i * DAY)); i += 1) current += 1;
    let longest = 0; let run = 0;
    for (let i = KEEP_DAYS - 1; i >= 0; i -= 1) { run = seen.has(dayOf(now - i * DAY)) ? run + 1 : 0; longest = Math.max(longest, run); }
    const last7 = Array.from({ length: 7 }, (_, k) => { const d = dayOf(now - (6 - k) * DAY); return { day: d, visited: seen.has(d) }; });
    return { current, longest, visited_today: today, last7 };
};

const purge = async (now = Date.now()) => db.MediaResearchVisit.destroy({ where: { day: { [Op.lt]: dayOf(now - KEEP_DAYS * DAY) } } });
const erase = async (userId) => { await db.MediaResearchVisit.destroy({ where: { user_id: userId } }); };
const exportRows = async (userId) => (await db.MediaResearchVisit.findAll({ where: { user_id: userId }, attributes: ['day'], order: [['day', 'ASC']], raw: true })).map((r) => String(r.day).slice(0, 10));

module.exports = { record, streak, purge, erase, exportRows, dayOf };
