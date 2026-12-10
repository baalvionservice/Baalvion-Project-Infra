'use strict';
// Records the titles of videos that are doing well, and notes when a title changes. YouTube keeps no title history,
// so only changes made while a video is being watched can be known. 1 unit per 50 videos.
const { Op } = require('sequelize');
const research = require('./research');
const { pool } = require('./discover');

const DAY = 86_400_000;
const MAX_WATCHED = 400;
// YouTube data is kept 30 days at most.
const cutoff = (now) => new Date(now - 30 * DAY);

// Loaded when used, so the pure part can be tested without a database.
const models = () => require('../models');

const purge = (now = Date.now()) => models().MediaResearchTitleWatch.destroy({ where: { first_seen: { [Op.lt]: cutoff(now) } } });

/** What to save for a watched video given what YouTube says now. A changed title keeps the one before it. */
const observe = (kept, { title, views }, now) => {
    const next = { views, checked_at: new Date(now) };
    if (title === kept.title) return next;
    return { ...next, title, old_title: kept.title, changed_at: new Date(now), views_at_change: views };
};

const run = async ({ now = Date.now(), fetcher } = {}) => {
    if (!research.enabled()) return { skipped: 'no API key' };
    const db = models();
    await purge(now);
    const kept = new Map((await db.MediaResearchTitleWatch.findAll()).map((r) => [r.video_id, r]));
    const rows = await db.MediaResearchExplore.findAll({
        where: { kind: 'keyword', explored_at: { [Op.gte]: cutoff(now) }, [Op.or]: [{ created_by: 'public' }, { created_by: { [Op.like]: 'user:%' } }] },
        order: [['explored_at', 'DESC']], limit: 1500,
    });
    const fresh = new Map(pool(rows, { shorts: true }).filter((v) => !kept.has(v.id)).slice(0, Math.max(0, MAX_WATCHED - kept.size)).map((v) => [v.id, v]));
    const ids = [...kept.keys(), ...fresh.keys()];
    const api = research.makeApi(db, { fetcher, now: () => now });
    let added = 0; let changed = 0;
    for (let i = 0; i < ids.length; i += 50) {
        const group = ids.slice(i, i + 50);
        const items = new Map(((await api('videos', { part: 'snippet,statistics', id: group.join(',') })).items ?? []).map((v) => [v.id, v]));
        for (const id of group) {
            const item = items.get(id);
            const row = kept.get(id);
            // Deleted or private now: we must not keep it.
            if (!item) { if (row) await row.destroy(); continue; }
            const seen = { title: String(item.snippet.title).slice(0, 200), views: Number(item.statistics.viewCount ?? 0) };
            if (row) {
                const next = observe(row, seen, now);
                if (next.old_title) changed += 1;
                await row.update(next);
            } else {
                const v = fresh.get(id);
                await db.MediaResearchTitleWatch.create({
                    video_id: id, title: seen.title, channel: String(item.snippet.channelTitle).slice(0, 200), region: v.region, keyword: v.keyword,
                    views: seen.views, first_seen: new Date(now), checked_at: new Date(now),
                });
                added += 1;
            }
        }
    }
    return { watched: ids.length, added, changed };
};

module.exports = { run, purge, observe };
