'use strict';
// Rank tracking for a signed-in user: pick a keyword and a video or channel, see its position in YouTube search over time.
const { z } = require('zod');
const db = require('../models');
const research = require('../service/research');
const rank = require('../service/researchRank');
const plans = require('../service/researchPlans');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const me = (req) => String(req.auth.userId);
const DAY = 86_400_000;
const RANGES = [30, 90, 180, 365];
// Positions move slowly and each check spends 100 units of a shared daily allowance, so a keyword is not re-checked within this window.
const RECHECK_MS = 6 * 3_600_000;

const schema = z.object({
    q: z.string().trim().min(2).max(80),
    region: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default('US'),
    language: z.string().trim().toLowerCase().regex(/^[a-z]{2}(-[a-z]{2})?$/).default('en'),
    kind: z.enum(['connected', 'tracked', 'video']),
    ref: z.union([z.string().trim().min(1).max(300), z.number().int()]),
}).strict();

const verified = (req) => {
    if (req.auth.emailVerified !== true) throw new AppError('EMAIL_NOT_VERIFIED', 'Please verify your email address first. We sent you a link when you signed up.', 403);
};

const view = (t, points, latest) => {
    const found = points.filter((p) => p.rank != null);
    const first = found[0]?.rank ?? null; const last = latest?.rank ?? null;
    return {
        id: t.id, q: t.q, region: t.region, language: t.language, kind: t.kind, target_id: t.target_id, target_label: t.target_label, created_at: t.created_at,
        latest: latest ? { day: latest.day, rank: latest.rank, checked_at: latest.checked_at } : null,
        best: found.length ? Math.min(...found.map((p) => p.rank)) : null,
        // Positive means it moved up (a smaller number is better), from the first found position in range to the latest.
        moved: points.length > 1 && first != null && last != null ? first - last : null,
        points: points.map((p) => ({ day: p.day, rank: p.rank })),
    };
};

exports.list = handler(async (req, res) => {
    const days = RANGES.includes(Number(req.query.days)) ? Number(req.query.days) : 90;
    const tracks = await db.MediaResearchRankTrack.findAll({ where: { user_id: me(req) }, order: [['id', 'DESC']], raw: true });
    const ids = tracks.map((t) => t.id);
    const cutoff = new Date(Date.now() - days * DAY).toISOString().slice(0, 10);
    const checks = ids.length ? await db.MediaResearchRankCheck.findAll({ where: { track_id: ids }, order: [['day', 'ASC']], raw: true }) : [];
    const items = tracks.map((t) => {
        const mine = checks.filter((c) => c.track_id === t.id);
        return view(t, mine.filter((c) => c.day >= cutoff), mine[mine.length - 1] ?? null);
    });
    const plan = await plans.planFor(me(req));
    return sendSuccess(req, res, { days, limit: rank.limitFor(plan), used: tracks.length, enabled: research.enabled(), auto: process.env.RESEARCH_AUTO === 'true', items });
});

/** Works out which YouTube channel or video is being followed, from something the person already owns or tracks, or a pasted video link. */
const resolveTarget = async (req, { kind, ref }) => {
    if (kind === 'connected') {
        const c = await db.MediaResearchConnection.findOne({ where: { id: Number(ref) || 0, user_id: me(req) } });
        if (!c) throw notFound('Connected channel');
        return { kind: 'channel', id: c.youtube_channel_id, label: c.title };
    }
    if (kind === 'tracked') {
        const link = await db.MediaResearchUserTrack.findOne({ where: { user_id: me(req), channel_id: Number(ref) || 0 } });
        const ch = link && await db.MediaResearchChannel.findByPk(link.channel_id);
        if (!ch) throw notFound('Tracked channel');
        return { kind: 'channel', id: ch.youtube_id, label: ch.title };
    }
    const id = rank.parseVideoId(ref);
    if (!id) throw new AppError('VALIDATION_ERROR', 'Paste a YouTube video link or the 11-character video id.', 400);
    let label = `Video ${id}`;
    if (research.enabled()) {
        try {
            const item = ((await research.makeApi(db, { scope: 'public' })('videos', { part: 'snippet', id })).items ?? [])[0];
            if (!item) throw new AppError('NOT_FOUND', 'YouTube has no video with that link.', 404);
            label = item.snippet.title.slice(0, 200);
        } catch (err) { if (err.code !== 'QUOTA' && err.code !== 'BAD_GATEWAY') throw err; }
    }
    return { kind: 'video', id, label };
};

exports.add = handler(async (req, res) => {
    verified(req);
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) throw invalid(parsed);
    const { q, region, language, kind, ref } = parsed.data;
    const limit = rank.limitFor(await plans.planFor(me(req)));
    const target = await resolveTarget(req, { kind, ref });
    const where = { user_id: me(req), q: rank.normalise(q), region, language, kind: target.kind, target_id: target.id };
    const existing = await db.MediaResearchRankTrack.findOne({ where });
    if (existing) return sendSuccess(req, res, view(existing.get({ plain: true }), [], null), 200);
    if ((await db.MediaResearchRankTrack.count({ where: { user_id: me(req) } })) >= limit) {
        throw new AppError('LIMIT', `You can follow up to ${limit} keyword positions on your plan. Remove one to add another.`, 409);
    }
    const row = await db.MediaResearchRankTrack.create({ ...where, target_label: target.label });
    return sendSuccess(req, res, view(row.get({ plain: true }), [], null), 201);
});

exports.remove = handler(async (req, res) => {
    const row = await db.MediaResearchRankTrack.findOne({ where: { id: idOf(req), user_id: me(req) } });
    if (!row) throw notFound('Rank tracker');
    await row.destroy();
    return sendSuccess(req, res, { removed: true });
});

/** Checks now. Costs one 100-unit search from the shared daily allowance, so it is refused if the keyword was just checked. */
exports.check = handler(async (req, res) => {
    verified(req);
    const row = await db.MediaResearchRankTrack.findOne({ where: { id: idOf(req), user_id: me(req) } });
    if (!row) throw notFound('Rank tracker');
    if (!research.enabled()) throw new AppError('UNAVAILABLE', 'YouTube research is not switched on yet (no API key on the server)', 503);
    const t = row.get({ plain: true });
    const last = await db.MediaResearchRankCheck.findOne({ where: { track_id: t.id }, order: [['checked_at', 'DESC']] });
    if (last && Date.now() - new Date(last.checked_at).getTime() < RECHECK_MS) {
        throw new AppError('TOO_SOON', 'This was checked a few hours ago. Positions rarely change that fast, and every check uses part of a shared daily allowance. Try again later.', 429);
    }
    // Everyone following the same keyword gets the same result from this one search.
    const sharing = await db.MediaResearchRankTrack.findAll({ where: { q: t.q, region: t.region, language: t.language }, raw: true });
    await rank.checkKey(research.makeApi(db), sharing);
    const latest = await db.MediaResearchRankCheck.findOne({ where: { track_id: t.id }, order: [['day', 'DESC']], raw: true });
    return sendSuccess(req, res, { id: t.id, latest: { day: latest.day, rank: latest.rank, checked_at: latest.checked_at } });
});

exports.erase = async (userId) => db.MediaResearchRankTrack.destroy({ where: { user_id: String(userId) } });
exports.exportRows = async (userId) => {
    const tracks = await db.MediaResearchRankTrack.findAll({ where: { user_id: String(userId) }, raw: true });
    const checks = tracks.length ? await db.MediaResearchRankCheck.findAll({ where: { track_id: tracks.map((t) => t.id) }, order: [['day', 'ASC']], raw: true }) : [];
    return tracks.map((t) => ({
        keyword: t.q, region: t.region, language: t.language, follows: t.kind, target_id: t.target_id, target: t.target_label, since: t.created_at,
        positions: checks.filter((c) => c.track_id === t.id).map((c) => ({ day: c.day, position: c.rank, checked_at: c.checked_at })),
    }));
};
