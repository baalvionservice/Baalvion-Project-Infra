'use strict';
// The week's fastest-growing videos, worked out from the hourly trending lists we already saved. No extra YouTube units.
// "Growth" is real: a video's views in the first list it appeared in against its views in the last, over the hours between them.
// A video seen only once, or for under 12 hours, is left out, because one reading cannot show growth.
const { Op } = require('sequelize');

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MIN_SPAN_HOURS = 12;
const BIG = ['US', 'IN', 'GB', 'CA', 'AU', 'DE', 'FR', 'ES', 'BR', 'MX', 'ID', 'PH', 'JP', 'KR'];

/** rows: [{ region, explored_at, result }] with result.items from the trending list. Pure. */
const summarise = (rows, now = Date.now()) => {
    const videos = new Map();
    for (const row of rows) {
        const t = new Date(row.explored_at).getTime();
        for (const v of row.result?.items ?? []) {
            if (!v.id || !(v.views >= 0)) continue;
            const e = videos.get(v.id) ?? { id: v.id, title: v.title, channel: v.channel, published: v.published ?? null, snaps: [], regions: new Set() };
            e.snaps.push({ t, views: v.views });
            e.regions.add(row.region);
            e.title = v.title;
            videos.set(v.id, e);
        }
    }
    const grown = [];
    for (const e of videos.values()) {
        e.snaps.sort((a, b) => a.t - b.t);
        const first = e.snaps[0];
        const last = e.snaps[e.snaps.length - 1];
        const hours = (last.t - first.t) / HOUR;
        const gained = last.views - first.views;
        if (hours < MIN_SPAN_HOURS || gained <= 0) continue;
        grown.push({ id: e.id, title: e.title, channel: e.channel, published: e.published, views: last.views, gained, hours: Math.round(hours), per_hour: Math.round(gained / hours), regions: [...e.regions].sort(), seen_in: e.regions.size });
    }
    const byRate = (a, b) => b.per_hour - a.per_hour;
    const world = [...grown].sort(byRate).slice(0, 50);
    const regions = {};
    for (const code of BIG) regions[code] = grown.filter((v) => v.regions.includes(code)).sort(byRate).slice(0, 10);
    const times = rows.map((r) => new Date(r.explored_at).getTime());
    return {
        generated_at: new Date(now).toISOString(),
        from: times.length ? new Date(Math.min(...times)).toISOString() : null,
        to: times.length ? new Date(Math.max(...times)).toISOString() : null,
        lists: rows.length, videos_seen: videos.size, videos_with_growth: grown.length,
        world, regions,
        note: 'Views gained between the first and last time a video appeared on YouTube’s most-popular lists this week, divided by the hours between. Only videos seen at least 12 hours apart are included. A reading of the lists we saved, not of all of YouTube.',
    };
};

/** One saved list per country every 6 hours for the last 7 days, so the weekly page needs little memory. */
const loadRows = (database, now) => database.sequelize.query(
    `SELECT DISTINCT ON (region, floor(extract(epoch from explored_at) / 21600)) region, explored_at, result
       FROM brand.media_research_explores
      WHERE kind = 'trending' AND q = 'trending' AND explored_at > :since
      ORDER BY region, floor(extract(epoch from explored_at) / 21600), explored_at ASC`,
    { replacements: { since: new Date(now - 7 * DAY).toISOString() }, type: database.sequelize.QueryTypes.SELECT });

/** Builds the page's data and saves it, unless one was saved in the last 20 hours. */
const maybeBuild = async ({ now = Date.now(), database = require('../models') } = {}) => {
    const recent = await database.MediaResearchExplore.findOne({ where: { kind: 'weekly', q: 'weekly', explored_at: { [Op.gte]: new Date(now - 20 * HOUR) } }, attributes: ['id'] });
    if (recent) return { skipped: 'already built today' };
    const result = summarise(await loadRows(database, now), now);
    await database.MediaResearchExplore.create({ kind: 'weekly', q: 'weekly', region: 'ZZ', language: '--', explored_at: new Date(now), score: null, result, created_by: 'system' });
    return { lists: result.lists, with_growth: result.videos_with_growth };
};

/** The newest saved weekly page data, or null before the first one is built. */
const latest = async (database = require('../models')) => {
    const row = await database.MediaResearchExplore.findOne({ where: { kind: 'weekly', q: 'weekly' }, order: [['explored_at', 'DESC']] });
    return row ? row.result : null;
};

module.exports = { summarise, maybeBuild, latest, BIG, MIN_SPAN_HOURS };
