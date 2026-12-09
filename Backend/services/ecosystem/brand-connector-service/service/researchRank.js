'use strict';
// Rank tracking: where a video or channel appears in YouTube search for a keyword. One search answers every person tracking the
// same keyword, region and language, so the cost grows with the number of distinct keywords, not people. Position is 1..50, or null when the
// target was not in the first 50 results. Nothing here is search volume or traffic: it is the order YouTube returned at the moment of the check.
const db = require('../models');
const research = require('./research');

const RESULTS = 50;
// What a plan allows. The plan catalog in the database does not carry this limit yet, so plans fall back to these by id.
const DEFAULT_LIMITS = { free: 3, creator: 20, agency: 100 };
const limitFor = (plan) => (Number.isInteger(plan.rankTracks) ? plan.rankTracks : (DEFAULT_LIMITS[plan.id] ?? DEFAULT_LIMITS.free));

const dayOf = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
const keyOf = (t) => `${t.q}|${t.region}|${t.language}`;
const normalise = (q) => String(q).toLowerCase().replace(/\s+/g, ' ').trim();

/** 1-based position of the track's target in a YouTube search result list, or null. Pure. */
const locate = (items, track) => {
    const list = (items ?? []).filter((i) => i?.id?.videoId);
    for (let i = 0; i < Math.min(list.length, RESULTS); i += 1) {
        const hit = track.kind === 'video' ? list[i].id.videoId === track.target_id : list[i].snippet?.channelId === track.target_id;
        if (hit) return i + 1;
    }
    return null;
};

/** A video id from a pasted link or a bare id. Returns null for anything else. Pure. */
const parseVideoId = (input) => {
    const text = String(input ?? '').trim();
    if (/^[\w-]{11}$/.test(text)) return text;
    let url;
    try { url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`); } catch { return null; }
    const host = url.hostname.replace(/^(www\.|m\.)/i, '').toLowerCase();
    const parts = url.pathname.split('/').filter(Boolean);
    let id = null;
    if (host === 'youtu.be') id = parts[0];
    else if (host === 'youtube.com') id = parts[0] === 'watch' ? url.searchParams.get('v') : ['shorts', 'embed', 'live'].includes(parts[0]) ? parts[1] : null;
    return /^[\w-]{11}$/.test(id ?? '') ? id : null;
};

/** Runs one search and writes today's position for each track that shares it. Costs one search. */
const checkKey = async (api, tracks, now = Date.now()) => {
    const { q, region, language } = tracks[0];
    const found = (await api('search', { part: 'snippet', type: 'video', q, maxResults: String(RESULTS), relevanceLanguage: language, regionCode: region })).items ?? [];
    const day = dayOf(now);
    for (const t of tracks) {
        const rank = locate(found, t);
        const hit = rank ? found.filter((i) => i?.id?.videoId)[rank - 1] : null;
        const label = hit && (t.kind === 'video' ? hit.snippet?.title : hit.snippet?.channelTitle);
        // The label is YouTube text: refresh it whenever we see the target so it never goes stale past the storage window.
        if (label) await db.sequelize.query('UPDATE brand.media_research_rank_tracks SET target_label = :l, updated_at = :n WHERE id = :id', { replacements: { l: String(label).slice(0, 200), n: new Date(now).toISOString(), id: t.id } });
        const row = await db.MediaResearchRankCheck.findOne({ where: { track_id: t.id, day } });
        if (row) await row.update({ rank, checked_at: new Date(now) });
        else await db.MediaResearchRankCheck.create({ track_id: t.id, day, rank, checked_at: new Date(now) });
    }
};

/**
 * The scheduled pass: every track not yet checked today, one search per distinct keyword, stopping when the allowance
 * (minus the reserve the caller keeps) runs low. Suspended people are skipped, and a person who is over their plan's
 * limit (after a downgrade) only has their oldest tracks checked.
 */
const runDue = async ({ api, now = Date.now(), spare }) => {
    const tracks = await db.MediaResearchRankTrack.findAll({ order: [['id', 'ASC']], raw: true });
    if (!tracks.length) return 0;
    const today = dayOf(now);
    const done = new Set((await db.MediaResearchRankCheck.findAll({ where: { day: today, track_id: tracks.map((t) => t.id) }, attributes: ['track_id'], raw: true })).map((r) => r.track_id));
    const blocked = new Set((await db.MediaResearchBlock.findAll({ attributes: ['user_id'], raw: true })).map((b) => b.user_id));
    const byUser = new Map();
    for (const t of tracks) (byUser.get(t.user_id) ?? byUser.set(t.user_id, []).get(t.user_id)).push(t);
    const groups = new Map();
    for (const [user, list] of byUser) {
        if (blocked.has(user)) continue;
        const allowed = list.slice(0, limitFor(await require('./researchPlans').planFor(user, now)));
        for (const t of allowed) if (!done.has(t.id)) (groups.get(keyOf(t)) ?? groups.set(keyOf(t), []).get(keyOf(t))).push(t);
    }
    let searches = 0;
    for (const group of groups.values()) {
        const free = await spare();
        if (free.searches < 1 || free.units < 5) break;
        try { await checkKey(api, group, now); searches += 1; } catch (err) {
            console.error('[BaalvionMedia] rank job:', group[0].q, err.message);
            if (err.code === 'QUOTA') break;
        }
    }
    return searches;
};

module.exports = { RESULTS, DEFAULT_LIMITS, limitFor, dayOf, normalise, locate, parseVideoId, checkKey, runDue };
