'use strict';
// My Reports: saved widget layouts (the data is read live when the report is opened) and the top-videos list from tracked channels' latest public snapshots.
const { z } = require('zod');
const db = require('../models');
const plans = require('../service/researchPlans');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const me = (req) => String(req.auth.userId);
const parse = (schema, value) => { const p = schema.safeParse(value ?? {}); if (!p.success) throw invalid(p); return p.data; };
const limitFor = (plan) => plan.reports ?? Math.max(5, (plan.projects ?? 2) * 2);

/** Every widget reads data the person already has: no widget can show anything the app does not already hold. */
const WIDGETS = ['kpis', 'keyword_trend', 'keyword_table', 'channel_views', 'competitors', 'rank_positions', 'top_videos'];
const TEMPLATES = { keyword_progress: ['kpis', 'keyword_trend', 'keyword_table'], competitor_snapshot: ['competitors', 'top_videos'], channel_performance: ['kpis', 'channel_views', 'rank_positions'] };

const fields = z.object({
    name: z.string().trim().min(1).max(80),
    template: z.enum(Object.keys(TEMPLATES)).nullable(),
    widgets: z.array(z.enum(WIDGETS)).min(1).max(WIDGETS.length).refine((a) => new Set(a).size === a.length, 'Each widget can be added once'),
}).partial().strict();

const present = (r) => ({ id: r.id, name: r.name, template: r.template, widgets: r.widgets, created_at: r.created_at, updated_at: r.updated_at });
const find = async (req) => { const r = await db.MediaResearchReport.findOne({ where: { id: idOf(req), user_id: me(req) } }); if (!r) throw notFound('Report'); return r; };

exports.catalog = { WIDGETS, TEMPLATES };

exports.list = handler(async (req, res) => {
    const rows = await db.MediaResearchReport.findAll({ where: { user_id: me(req) }, order: [['updated_at', 'DESC']] });
    return sendSuccess(req, res, { limit: limitFor(await plans.planFor(me(req))), widgets: WIDGETS, templates: TEMPLATES, items: rows.map(present) });
});

exports.create = handler(async (req, res) => {
    const body = parse(fields.required({ name: true }), req.body);
    const widgets = body.widgets ?? (body.template ? TEMPLATES[body.template] : null);
    if (!widgets) throw new AppError('VALIDATION_ERROR', 'Pick a template or at least one widget.', 400);
    const plan = await plans.planFor(me(req)); const max = limitFor(plan);
    if ((await db.MediaResearchReport.count({ where: { user_id: me(req) } })) >= max) throw new AppError('LIMIT', `The ${plan.name} plan allows ${max} saved report${max === 1 ? '' : 's'}. Upgrade for more.`, 403);
    const r = await db.MediaResearchReport.create({ user_id: me(req), name: body.name, template: body.template ?? null, widgets });
    return sendSuccess(req, res, present(r), 201);
});

exports.update = handler(async (req, res) => {
    const r = await find(req); const body = parse(fields, req.body);
    await r.update(body);
    return sendSuccess(req, res, present(r));
});

exports.remove = handler(async (req, res) => { const r = await find(req); await r.destroy(); return sendSuccess(req, res, { removed: true }); });

exports.erase = async (userId) => db.MediaResearchReport.destroy({ where: { user_id: String(userId) } });
exports.exportRows = async (userId) => db.MediaResearchReport.findAll({ where: { user_id: String(userId) }, attributes: ['name', 'template', 'widgets', 'created_at'], raw: true });

/** Best recent videos across the channels the caller tracks, from the latest stored snapshot of each. No YouTube units are spent. */
exports.topVideos = handler(async (req, res) => {
    const days = [30, 90, 365].includes(Number(req.query.days)) ? Number(req.query.days) : 90;
    const links = await db.MediaResearchUserTrack.findAll({ where: { user_id: me(req) }, attributes: ['channel_id'], raw: true });
    const ids = links.map((l) => l.channel_id);
    if (!ids.length) return sendSuccess(req, res, { channels: 0, days, items: [] });
    const [snaps] = await db.sequelize.query('SELECT DISTINCT ON (channel_id) channel_id, taken_at, recent FROM brand.media_research_snapshots WHERE channel_id IN (:ids) ORDER BY channel_id, taken_at DESC', { replacements: { ids } });
    const chans = await db.MediaResearchChannel.findAll({ where: { id: ids }, attributes: ['id', 'title'], raw: true });
    const title = new Map(chans.map((c) => [c.id, c.title]));
    const since = Date.now() - days * 86_400_000; const now = Date.now();
    const items = [];
    for (const s of snaps) {
        for (const v of s.recent ?? []) {
            const t = new Date(v.published).getTime();
            if (!Number.isFinite(t) || t < since) continue;
            const age = Math.max(1, Math.round((now - t) / 86_400_000));
            items.push({ id: v.id, title: String(v.title ?? '').slice(0, 150), channel: title.get(s.channel_id) ?? 'Unknown', published: v.published, seconds: v.seconds ?? null, views: Number(v.views ?? 0), views_per_day: Math.round(Number(v.views ?? 0) / age), checked_at: s.taken_at });
        }
    }
    items.sort((a, b) => b.views - a.views);
    return sendSuccess(req, res, { channels: snaps.length, days, items: items.slice(0, 50) });
});
