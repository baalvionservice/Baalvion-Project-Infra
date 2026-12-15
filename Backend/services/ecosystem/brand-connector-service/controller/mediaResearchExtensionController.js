'use strict';
// Pairing the browser extension with a research account, and the few things the extension may do once paired. See service/researchExtension.js.
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const plans = require('../service/researchPlans');
const ext = require('../service/researchExtension');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const me = (req) => String(req.auth.userId);
const parse = (schema, value) => { const p = schema.safeParse(value); if (!p.success) throw invalid(p); return p.data; };
const DAY = 86_400_000;
const live = (userId) => ({ user_id: userId, revoked_at: null, expires_at: { [Op.gt]: new Date() } });

// ---- on the site, signed in with the normal account session ----

/** A short single-use code the person types into the extension. */
exports.pair = handler(async (req, res) => {
    const userId = me(req);
    if ((await db.MediaResearchExtensionToken.count({ where: live(userId) })) >= ext.MAX_DEVICES) throw new AppError('LIMIT', `You can connect up to ${ext.MAX_DEVICES} browsers. Remove one first.`, 409);
    const open = await db.MediaResearchExtensionCode.count({ where: { user_id: userId, used_at: null, expires_at: { [Op.gt]: new Date() } } });
    if (open >= ext.MAX_LIVE_CODES) throw new AppError('RATE_LIMITED', 'You already have unused codes. Use one, or wait for them to expire.', 429);
    const code = ext.newCode();
    const expires = new Date(Date.now() + ext.CODE_MINUTES * 60_000);
    await db.MediaResearchExtensionCode.create({ code_hash: ext.sha256(code), user_id: userId, email_verified: req.auth.emailVerified === true, expires_at: expires });
    return sendSuccess(req, res, { code: ext.display(code), expires_at: expires, minutes: ext.CODE_MINUTES }, 201);
});

const deviceView = (t) => ({ id: t.id, label: t.label, connected_at: t.created_at, last_used_at: t.last_used_at, expires_at: t.expires_at });
exports.devices = handler(async (req, res) => {
    const rows = await db.MediaResearchExtensionToken.findAll({ where: live(me(req)), order: [['created_at', 'DESC']] });
    return sendSuccess(req, res, rows.map(deviceView));
});
exports.revokeDevice = handler(async (req, res) => {
    const row = await db.MediaResearchExtensionToken.findOne({ where: { id: idOf(req), user_id: me(req), revoked_at: null } });
    if (!row) throw notFound('Browser');
    await row.update({ revoked_at: new Date() });
    return sendSuccess(req, res, { removed: true });
});

// ---- the extension swaps a code for a device token (public, tightly rate limited) ----

exports.redeem = async (req, res, next) => {
    try {
        const { code: raw, label } = parse(z.object({ code: z.string().max(20), label: z.string().trim().max(60).optional() }).strict(), req.body);
        const code = ext.cleanCode(raw);
        const refuse = () => new AppError('INVALID_CODE', 'That code is not valid or has expired. Get a new one from your account page.', 400);
        if (!code) throw refuse();
        // One statement marks it used, so two requests cannot both win.
        const [rows] = await db.sequelize.query(
            'UPDATE brand.media_research_extension_codes SET used_at = now(), updated_at = now() WHERE code_hash = :h AND used_at IS NULL AND expires_at > now() RETURNING user_id, email_verified',
            { replacements: { h: ext.sha256(code) } });
        if (!rows.length) throw refuse();
        const { user_id: userId, email_verified: verified } = rows[0];
        if (await db.MediaResearchBlock.findByPk(userId)) throw new AppError('ACCOUNT_SUSPENDED', 'This account is suspended. Please contact support.', 403);
        if ((await db.MediaResearchExtensionToken.count({ where: live(userId) })) >= ext.MAX_DEVICES) throw new AppError('LIMIT', `This account already has ${ext.MAX_DEVICES} connected browsers. Remove one on the site first.`, 409);
        const token = ext.newToken();
        const expires = new Date(Date.now() + ext.TOKEN_DAYS * DAY);
        await db.MediaResearchExtensionToken.create({ user_id: userId, token_hash: ext.sha256(token), label: label || 'Browser extension', email_verified: verified === true, expires_at: expires });
        return sendSuccess(req, res, { token, expires_at: expires }, 201);
    } catch (err) { return next(err); }
};

// ---- the extension, with its device token ----

/** Sets req.auth from the token. The token reaches only this small API; it is not a login for anything else. */
exports.extAuth = async (req, res, next) => {
    try {
        const token = ext.bearer(req.headers.authorization);
        const bad = () => next(new AppError('UNAUTHORIZED', 'This browser is not connected. Connect it again from your account page.', 401));
        if (!token) return bad();
        const row = await db.MediaResearchExtensionToken.findOne({ where: { token_hash: ext.sha256(token), revoked_at: null, expires_at: { [Op.gt]: new Date() } } });
        if (!row) return bad();
        if (!row.last_used_at || Date.now() - new Date(row.last_used_at).getTime() > 10 * 60_000) await row.update({ last_used_at: new Date() }).catch(() => null);
        req.auth = { userId: row.user_id, emailVerified: row.email_verified === true, roles: [], extension: true, extensionTokenId: row.id };
        return next();
    } catch (err) { return next(err); }
};

/** The person's own connected channel in three numbers, so the panel can set it beside a keyword. Public YouTube figures only; nothing private. */
exports.channel = handler(async (req, res) => {
    const conn = await db.MediaResearchConnection.findOne({ where: { user_id: me(req) }, order: [['id', 'ASC']], attributes: ['youtube_channel_id', 'title'], raw: true });
    if (!conn) return sendSuccess(req, res, { connected: false });
    const o = await require('./mediaResearchOverviewController').lookup(require('../service/research').parseChannelRef(conn.youtube_channel_id));
    return sendSuccess(req, res, { connected: true, title: o.title || conn.title, subs: o.subs ? o.subs.value : null, typical_views: o.pace ? o.pace.typical_per_video : null, uploads_30d: o.pace ? o.pace.uploads_30d : null });
});

const siteBase = () => (process.env.RESEARCH_SITE_URL || 'https://research.baalvion.com').replace(/\/$/, '');

exports.me = handler(async (req, res) => {
    const userId = me(req);
    const p = await plans.planFor(userId);
    return sendSuccess(req, res, {
        plan: p.id, name: p.name, period_end: p.period_end, saved_limit: p.saved, saved_used: await db.MediaResearchSaved.count({ where: { user_id: userId } }),
        verified: req.auth.emailVerified === true, upgrade_url: `${siteBase()}/plan`, account_url: `${siteBase()}/account`, features: await require('../service/researchFeatures').all(),
    });
});

/**
 * Ideas from the person's own saved keywords only: the ones that currently look most open, the ones that improved since the last check, and how
 * many are stale. Nothing is guessed about their channel, and no other person's data is used.
 */
exports.suggestions = handler(async (req, res) => {
    const saved = await db.MediaResearchSaved.findAll({ where: { user_id: me(req) }, order: [['created_at', 'DESC']], limit: 200 });
    const checks = saved.length ? await db.MediaResearchSavedCheck.findAll({ where: { saved_id: saved.map((s) => s.id) }, order: [['checked_at', 'DESC']], limit: 2000, raw: true }) : [];
    const by = new Map();
    for (const c of checks) by.set(c.saved_id, [...(by.get(c.saved_id) ?? []), c]);
    const rows = saved.map((s) => {
        const [latest, before] = by.get(s.id) ?? [];
        return { q: s.q, region: s.region, language: s.language, score: latest ? latest.score : null, small_wins: latest ? latest.small_wins : null, change: latest && before ? latest.score - before.score : null, checked_at: latest ? latest.checked_at : null };
    });
    const scored = rows.filter((r) => r.score !== null);
    const stale = rows.filter((r) => !r.checked_at || Date.now() - new Date(r.checked_at).getTime() > 7 * DAY).length;
    return sendSuccess(req, res, {
        best_openings: [...scored].sort((a, b) => b.score - a.score).slice(0, 5),
        improving: scored.filter((r) => r.change > 0).sort((a, b) => b.change - a.change).slice(0, 3),
        saved_total: rows.length, needing_a_fresh_check: stale,
        note: 'Based only on keywords you saved. Scores are our own rule of thumb from the last check, not a YouTube number.',
    });
});

exports.disconnect = handler(async (req, res) => {
    await db.MediaResearchExtensionToken.update({ revoked_at: new Date() }, { where: { id: req.auth.extensionTokenId, user_id: me(req) } });
    return sendSuccess(req, res, { disconnected: true });
});

exports.erase = async (userId) => {
    await db.MediaResearchExtensionToken.destroy({ where: { user_id: userId } });
    await db.MediaResearchExtensionCode.destroy({ where: { user_id: userId } });
};
exports.exportRows = async (userId) => db.MediaResearchExtensionToken.findAll({ where: { user_id: userId }, attributes: ['label', 'created_at', 'last_used_at', 'expires_at', 'revoked_at'], raw: true });
