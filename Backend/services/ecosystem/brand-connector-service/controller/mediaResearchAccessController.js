'use strict';
// Applications for access to research.baalvion.com. A person lists their social profiles and audience; staff approve or decline.
// YouTube subscriber counts are read from YouTube. No other platform is checked: those figures are the person's own and are labelled so.
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const access = require('../service/researchAccess');
const research = require('../service/research');
const audit = require('../service/audit');
const { accountOf } = require('../service/accountEmail');
const { teamNotice } = require('../service/teamNotice');
const { findPage } = require('../utils/page');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const me = (req) => String(req.auth.userId);
const parse = (schema, value) => { const p = schema.safeParse(value); if (!p.success) throw invalid(p); return p.data; };

/** Platform -> the web addresses its profiles live on. An empty list accepts any https address. */
const PLATFORMS = {
    youtube: ['youtube.com'], instagram: ['instagram.com'], tiktok: ['tiktok.com'], facebook: ['facebook.com', 'fb.com'], x: ['x.com', 'twitter.com'],
    linkedin: ['linkedin.com'], threads: ['threads.net', 'threads.com'], snapchat: ['snapchat.com'], twitch: ['twitch.tv'], telegram: ['t.me', 'telegram.me'],
    whatsapp: ['whatsapp.com'], pinterest: ['pinterest.com', 'pin.it'], sharechat: ['sharechat.com'], other: [],
};
const onPlatform = (platform, address) => {
    let url; try { url = new URL(address); } catch { return false; }
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    const hosts = PLATFORMS[platform];
    const host = url.hostname.toLowerCase();
    return !hosts.length || hosts.some((h) => host === h || host.endsWith(`.${h}`));
};

// A loop, not a pattern: the text is the applicant's.
const trimSlashes = (text) => { let end = text.length; while (end > 0 && text[end - 1] === '/') end -= 1; return text.slice(0, end); };

const count = z.number().int().min(0).max(2_000_000_000);
const social = z.object({ platform: z.enum(Object.keys(PLATFORMS)), url: z.string().trim().max(300), followers: count, avg_views: count.nullish() }).strict()
    .refine((s) => onPlatform(s.platform, s.url), { message: 'Use the full https:// link to your profile on that platform', path: ['url'] });
const blank = (v) => (v === '' ? null : v);
const applicationSchema = z.object({
    name: z.string().trim().min(2).max(120),
    country: z.union([z.literal(''), z.string().trim().regex(/^[A-Za-z]{2}$/).toUpperCase()]).transform(blank).nullish(),
    niche: z.string().trim().max(60).transform(blank).nullish(),
    about: z.string().trim().max(1000).transform(blank).nullish(),
    socials: z.array(social).min(1).max(15),
    consent: z.literal(true),
}).strict();

/** Replaces a YouTube figure with YouTube's own. If YouTube cannot be asked right now, the person's figure stays, marked as theirs. */
const checkYouTube = async (entry) => {
    const own = { ...entry, source: 'self_reported' };
    if (entry.platform !== 'youtube' || !research.enabled()) return own;
    const ref = research.parseChannelRef(entry.url);
    let item;
    try { item = await research.resolve(research.makeApi(db, { scope: 'public' }), ref); } catch (err) {
        if (err.code === 'NOT_FOUND') throw new AppError('VALIDATION_ERROR', 'YouTube has no channel at that link.', 400);
        console.error('[BaalvionMedia] access check:', err.message);
        return own;
    }
    const hidden = item.statistics?.hiddenSubscriberCount;
    return {
        ...entry, channel_id: item.id, title: String(item.snippet?.title ?? '').slice(0, 200), checked_at: new Date().toISOString(),
        ...(hidden ? { source: 'self_reported' } : { followers: Number(item.statistics?.subscriberCount ?? 0), source: 'youtube' }),
    };
};

/** Marks the YouTube entries whose channel the person signed in to with Google, which proves it is theirs. */
const withOwnership = async (rows) => {
    const conns = rows.length ? await db.MediaResearchConnection.findAll({ where: { user_id: rows.map((r) => r.user_id) }, attributes: ['user_id', 'youtube_channel_id', 'title'], raw: true }) : [];
    return rows.map((r) => {
        const owned = conns.filter((c) => c.user_id === r.user_id);
        return { ...r, socials: (r.socials ?? []).map((s) => ({ ...s, owner_proved: Boolean(s.channel_id && owned.some((c) => c.youtube_channel_id === s.channel_id)) })), connected_channels: owned.map((c) => ({ youtube_channel_id: c.youtube_channel_id, title: c.title })) };
    });
};
const plain = (row) => { const r = row.get({ plain: true }); return { ...r, total_followers: Number(r.total_followers), submitted_at: row.submitted_at }; };
const mineView = ({ staff_note, decided_by, user_id, ...rest }) => ({ ...rest, note_from_us: rest.status === 'declined' ? staff_note : null });

const answer = async (req) => {
    const row = await db.MediaResearchAccess.findOne({ where: { user_id: me(req) } });
    const [application] = row ? await withOwnership([plain(row)]) : [null];
    return { state: await access.stateOf(req.auth), application: application ? mineView(application) : null, platforms: Object.keys(PLATFORMS) };
};

exports.mine = handler(async (req, res) => sendSuccess(req, res, await answer(req)));

exports.apply = handler(async (req, res) => {
    if (req.auth.emailVerified !== true) throw new AppError('EMAIL_NOT_VERIFIED', 'Please verify your email address first. We sent you a link when you signed up.', 403);
    const { consent, socials, ...fields } = parse(applicationSchema, req.body);
    if (new Set(socials.map((s) => trimSlashes(s.url.toLowerCase()))).size !== socials.length) throw new AppError('VALIDATION_ERROR', 'The same profile is listed twice.', 400);
    const checked = [];
    for (const entry of socials) checked.push(await checkYouTube(entry));
    const email = (await accountOf(req, '').catch(() => ({ email: null }))).email || null;
    const existing = await db.MediaResearchAccess.findOne({ where: { user_id: me(req) } });
    // Approval survives an update; a declined or new application goes (back) into the queue.
    const status = existing?.status === 'approved' ? 'approved' : 'waiting';
    const data = { ...fields, socials: checked, total_followers: checked.reduce((n, s) => n + s.followers, 0), status, ...(email ? { email } : {}) };
    if (existing) await existing.update({ ...data, ...(existing.status === 'declined' ? { staff_note: null, decided_by: null, decided_at: null, submitted_at: new Date() } : {}) });
    else await db.MediaResearchAccess.create({ ...data, user_id: me(req), submitted_at: new Date() });
    if (status === 'waiting' && existing?.status !== 'waiting') await teamNotice('research access application');
    return sendSuccess(req, res, await answer(req), existing ? 200 : 201);
});

exports.erase = (userId) => db.MediaResearchAccess.destroy({ where: { user_id: userId } });
exports.exportRows = async (userId) => {
    const row = await db.MediaResearchAccess.findOne({ where: { user_id: userId } });
    if (!row) return null;
    const { user_id, decided_by, id, ...rest } = plain(row);
    return rest;
};

// ── Staff ──
exports.staffList = handler(async (req, res) => {
    const status = ['waiting', 'approved', 'declined'].includes(req.query.status) ? req.query.status : null;
    const rows = await findPage(req, res, db.MediaResearchAccess, { where: status ? { status, name: { [Op.ne]: null } } : { name: { [Op.ne]: null } }, search: ['name', 'email', 'niche'], sortable: ['name', 'total_followers', 'status', 'country'] });
    return sendSuccess(req, res, await withOwnership(rows.map(plain)));
});

exports.staffSummary = handler(async (req, res) => {
    const counts = {};
    for (const s of ['waiting', 'approved', 'declined']) counts[s] = await db.MediaResearchAccess.count({ where: { status: s, name: { [Op.ne]: null } } });
    return sendSuccess(req, res, { gate_on: await access.gateOn(), counts });
});

exports.decide = handler(async (req, res) => {
    const d = parse(z.object({ decision: z.enum(['approve', 'decline']), note: z.string().trim().max(500).optional() }).strict(), req.body);
    if (d.decision === 'decline' && !d.note) throw new AppError('VALIDATION_ERROR', 'Say why, so the person knows what to change.', 400);
    const row = await db.MediaResearchAccess.findByPk(idOf(req));
    if (!row) throw notFound('Application');
    const status = d.decision === 'approve' ? 'approved' : 'declined';
    if (row.status === status) throw new AppError('CONFLICT', `This application is already ${status}`, 409);
    await db.sequelize.transaction(async (t) => {
        const before = { status: row.status };
        await row.update({ status, staff_note: d.note || null, decided_by: me(req), decided_at: new Date() }, { transaction: t });
        await audit.record(req, { action: 'research.access_decided', targetType: 'research_access', targetId: row.id, before, after: { status }, note: d.note || null }, t);
    });
    return sendSuccess(req, res, { id: row.id, status });
});

exports.setGate = handler(async (req, res) => {
    const d = parse(z.object({ on: z.boolean(), note: z.string().trim().min(2).max(200) }).strict(), req.body);
    const before = { on: await access.gateOn() };
    await db.MediaResearchSetting.upsert({ key: access.KEY, value: { on: d.on }, updated_by: me(req) });
    access.invalidate();
    await audit.record(req, { action: 'research.waitlist_switched', targetType: 'research_access_gate', targetId: 'gate', before, after: { on: d.on }, note: d.note });
    return sendSuccess(req, res, { gate_on: d.on });
});

exports.PLATFORMS = PLATFORMS;
exports.onPlatform = onPlatform;
