'use strict';
// Read-only analysis over data the person already owns or tracks: keyword score history, and the terms competitors use. No YouTube units are spent.
const { Op } = require('sequelize');
const db = require('../models');
const { sendSuccess } = require('../utils/response');
const { handler } = require('../utils/handler');

const DAY = 86_400_000;
const me = (req) => String(req.auth.userId);
const iso = (d) => new Date(d).toISOString().slice(0, 10);
const RANGES = [30, 90, 180, 365];

/** Score history for every saved keyword, one point per day it was checked. */
exports.tracking = handler(async (req, res) => {
    const days = RANGES.includes(Number(req.query.days)) ? Number(req.query.days) : 90;
    const region = /^[A-Za-z]{2}$/.test(String(req.query.region ?? '')) ? String(req.query.region).toUpperCase() : null;
    const saved = await db.MediaResearchSaved.findAll({ where: { user_id: me(req), ...(region ? { region } : {}) }, order: [['created_at', 'DESC']], limit: 50, raw: true });
    const checks = saved.length
        ? await db.MediaResearchSavedCheck.findAll({ where: { saved_id: { [Op.in]: saved.map((s) => s.id) }, checked_at: { [Op.gte]: new Date(Date.now() - days * DAY) } }, order: [['checked_at', 'ASC']], raw: true })
        : [];
    const by = new Map();
    for (const c of checks) (by.get(c.saved_id) ?? by.set(c.saved_id, new Map()).get(c.saved_id)).set(iso(c.checked_at), c.score); // last check of a day wins
    const keywords = saved.map((s) => {
        const points = [...(by.get(s.id) ?? new Map()).entries()].map(([day, score]) => ({ day, score }));
        const first = points[0]?.score ?? null; const last = points.length ? points[points.length - 1].score : null;
        return { id: s.id, q: s.q, region: s.region, language: s.language, points, latest: last, change: first != null && last != null && points.length > 1 ? last - first : null };
    });
    return sendSuccess(req, res, { days, retention_days: require('../service/researchRetention').policy().stats_days, keywords, regions: [...new Set((await db.MediaResearchSaved.findAll({ where: { user_id: me(req) }, attributes: ['region'], raw: true })).map((r) => r.region))] });
});

const clean = (t) => String(t).toLowerCase().replace(/\s+/g, ' ').trim();

/** Terms used on tracked competitors' recent videos that do not appear in the person's own saved keywords. */
exports.gap = handler(async (req, res) => {
    const links = await db.MediaResearchUserTrack.findAll({ where: { user_id: me(req) }, attributes: ['channel_id'], raw: true });
    const ids = links.map((l) => l.channel_id);
    const mine = (await db.MediaResearchSaved.findAll({ where: { user_id: me(req) }, attributes: ['q'], raw: true })).map((s) => clean(s.q));
    if (!ids.length) return sendSuccess(req, res, { channels: 0, videos: 0, saved: mine.length, items: [] });
    const [latest] = await db.sequelize.query('SELECT DISTINCT ON (channel_id) channel_id, taken_at, recent FROM brand.media_research_snapshots WHERE channel_id IN (:ids) ORDER BY channel_id, taken_at DESC', { replacements: { ids } });
    const terms = new Map(); let videos = 0;
    for (const snap of latest) {
        for (const v of snap.recent ?? []) {
            videos += 1;
            for (const raw of new Set((v.tags ?? []).map(clean))) {
                if (raw.length < 3 || raw.length > 40) continue;
                const e = terms.get(raw) ?? { term: raw, videos: 0, channels: new Set(), views: 0 };
                e.videos += 1; e.channels.add(snap.channel_id); e.views += Number(v.views ?? 0); terms.set(raw, e);
            }
        }
    }
    const covered = (t) => mine.some((q) => q.length >= 3 && (t.includes(q) || q.includes(t)));
    const items = [...terms.values()].filter((e) => !covered(e.term))
        .map((e) => ({ term: e.term, videos: e.videos, channels: e.channels.size, avg_views: Math.round(e.views / e.videos) }))
        .sort((a, b) => b.channels - a.channels || b.videos - a.videos || b.avg_views - a.avg_views).slice(0, 40);
    // as_of is the oldest of the snapshots used, so the label never claims fresher data than the stalest channel in it.
    const as_of = latest.length ? new Date(Math.min(...latest.map((l) => new Date(l.taken_at).getTime()))).toISOString() : null;
    return sendSuccess(req, res, { channels: latest.length, videos, saved: mine.length, as_of, items });
});
