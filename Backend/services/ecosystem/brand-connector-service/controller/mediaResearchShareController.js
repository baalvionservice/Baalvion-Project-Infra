'use strict';
// Read-only share links for the dashboard, and in-app feedback. A link carries a random token (only its hash is stored), expires, and can be revoked.
// What a link shows is a fixed, reduced view: keyword scores and channel numbers. Never email, money, deals, usage, plan or anything private.
const crypto = require('crypto');
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const dash = require('./mediaResearchDashboardController');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const DAY = 86_400_000;
const MAX_LINKS = 5;
const me = (req) => String(req.auth.userId);
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const live = (userId) => ({ user_id: userId, revoked_at: null, expires_at: { [Op.gt]: new Date() } });
const parse = (schema, value) => { const p = schema.safeParse(value ?? {}); if (!p.success) throw invalid(p); return p.data; };

exports.create = handler(async (req, res) => {
    const { label, days } = parse(z.object({ label: z.string().trim().max(60).optional(), days: z.union([z.literal(7), z.literal(30), z.literal(90)]).optional() }).strict(), req.body);
    if ((await db.MediaResearchShare.count({ where: live(me(req)) })) >= MAX_LINKS) throw new AppError('LIMIT', `You can have ${MAX_LINKS} active share links. Remove one first.`, 409);
    const token = crypto.randomBytes(24).toString('base64url');
    const row = await db.MediaResearchShare.create({ user_id: me(req), token_hash: sha(token), label: label || 'Dashboard', expires_at: new Date(Date.now() + (days ?? 30) * DAY) });
    // The token is shown once; only its hash is kept.
    return sendSuccess(req, res, { id: row.id, token, path: `/shared/${token}`, expires_at: row.expires_at }, 201);
});

exports.list = handler(async (req, res) => {
    const rows = await db.MediaResearchShare.findAll({ where: live(me(req)), order: [['created_at', 'DESC']], attributes: ['id', 'label', 'expires_at', 'views', 'last_viewed_at', 'created_at'], raw: true });
    return sendSuccess(req, res, { items: rows, limit: MAX_LINKS });
});

exports.remove = handler(async (req, res) => {
    const row = await db.MediaResearchShare.findOne({ where: { id: idOf(req), user_id: me(req), revoked_at: null } });
    if (!row) throw notFound('Share link');
    await row.update({ revoked_at: new Date() });
    return sendSuccess(req, res, { removed: true });
});

/** Public. Unknown, expired and revoked links all look the same, so a link cannot be probed. */
exports.view = handler(async (req, res) => {
    const token = String(req.params.token ?? '');
    const row = token.length >= 20 && token.length <= 64 ? await db.MediaResearchShare.findOne({ where: { token_hash: sha(token), revoked_at: null, expires_at: { [Op.gt]: new Date() } } }) : null;
    if (!row) throw notFound('This link');
    await row.update({ views: row.views + 1, last_viewed_at: new Date() });
    const d = await dash.build(row.user_id, { days: 30 });
    return sendSuccess(req, res, {
        label: row.label, expires_at: row.expires_at,
        keywords: { average: d.keywords.average, trend: d.keywords.trend, items: d.keywords.items.slice(0, 30).map((k) => ({ q: k.q, region: k.region, score: k.score, previous: k.previous, small_wins: k.small_wins, history: k.history })) },
        channels: d.channels.connected ? { views: d.channels.views, subs: d.channels.subs, watch_hours: d.channels.watch_hours, titles: d.channels.list.map((c) => c.title) } : null,
    });
});

// ---- feedback ----
exports.feedback = handler(async (req, res) => {
    const { message, page } = parse(z.object({ message: z.string().trim().min(3).max(1000), page: z.string().trim().max(120).optional() }).strict(), req.body);
    const recent = await db.MediaResearchFeedback.count({ where: { user_id: me(req), created_at: { [Op.gte]: new Date(Date.now() - DAY) } } });
    if (recent >= 10) throw new AppError('RATE_LIMITED', 'Thank you. You have sent a lot of feedback today; please try again tomorrow.', 429);
    await db.MediaResearchFeedback.create({ user_id: me(req), message, page: page ?? null });
    return sendSuccess(req, res, { received: true }, 201);
});

// Staff: read what people sent (research.read). The sender's id is shown, never their email.
exports.staffFeedback = handler(async (req, res) => {
    const rows = await db.MediaResearchFeedback.findAll({ order: [['created_at', 'DESC']], limit: 100, raw: true });
    return sendSuccess(req, res, { items: rows.map((r) => ({ id: r.id, user_id: r.user_id, message: r.message, page: r.page, created_at: r.created_at ?? r.createdAt ?? null })) });
});

exports.erase = async (userId) => {
    await db.MediaResearchShare.destroy({ where: { user_id: userId } });
    await db.MediaResearchFeedback.destroy({ where: { user_id: userId } });
};
exports.exportRows = async (userId) => ({
    share_links: await db.MediaResearchShare.findAll({ where: { user_id: userId }, attributes: ['label', 'expires_at', 'revoked_at', 'views', 'created_at'], raw: true }),
    feedback: await db.MediaResearchFeedback.findAll({ where: { user_id: userId }, attributes: ['message', 'page', 'created_at'], raw: true }),
});
