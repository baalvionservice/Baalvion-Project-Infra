'use strict';
// Projects: a named group of one own channel (connected, or a tracked one), saved keywords, tracked competitors and a workspace.
// A project only points at things the caller already owns; it never copies or exposes anyone else's data. KPIs come from stored numbers, null when there are none.
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const plans = require('../service/researchPlans');
const staff = require('./mediaResearchController');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const DAY = 86_400_000;
const me = (req) => String(req.auth.userId);
const parse = (schema, value) => { const p = schema.safeParse(value ?? {}); if (!p.success) throw invalid(p); return p.data; };
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const limitFor = (plan) => plan.projects ?? Math.max(3, (plan.connect ?? 1) * 2);

const own = {
    connection: async (userId, id) => { if (id == null) return; if (!(await db.MediaResearchConnection.count({ where: { id, user_id: userId } }))) throw notFound('Connected channel'); },
    tracked: async (userId, id) => { if (id == null) return; if (!(await db.MediaResearchUserTrack.count({ where: { channel_id: id, user_id: userId } }))) throw notFound('Tracked channel'); },
    workspace: async (userId, id) => { if (id == null) return; if (!(await db.MediaResearchMember.count({ where: { workspace_id: id, user_id: userId } }))) throw notFound('Workspace'); },
    saved: async (userId, id) => { if (!(await db.MediaResearchSaved.count({ where: { id, user_id: userId } }))) throw notFound('Saved keyword'); },
};

const find = async (req) => {
    const p = await db.MediaResearchProject.findOne({ where: { id: idOf(req), user_id: me(req) } });
    if (!p) throw notFound('Project');
    return p;
};

const fields = z.object({
    name: z.string().trim().min(1).max(80),
    connection_id: z.number().int().positive().nullable(),
    channel_id: z.number().int().positive().nullable(),
    workspace_id: z.number().int().positive().nullable(),
}).partial().strict();

/** Numbers for the last 28 days against the 28 before, from analytics the person connected. */
const ownNumbers = async (connectionId, now = Date.now()) => {
    const rows = await db.MediaResearchConnectionDay.findAll({ where: { connection_id: connectionId, day: { [Op.gte]: day(now - 56 * DAY) } }, raw: true });
    const cut = day(now - 28 * DAY);
    const cur = rows.filter((r) => r.day >= cut); const prev = rows.filter((r) => r.day < cut);
    const sum = (a, k) => a.reduce((n, r) => n + Number(r[k] ?? 0), 0);
    if (!cur.length) return { synced: false };
    const v = sum(cur, 'views'); const pv = sum(prev, 'views');
    return {
        synced: true, days: cur.length, views: v, previous_views: prev.length ? pv : null, views_change: prev.length && pv > 0 ? Math.round(((v - pv) / pv) * 100) : null,
        subs_net: sum(cur, 'subs_gained') - sum(cur, 'subs_lost'), watch_hours: Math.round(sum(cur, 'watch_minutes') / 6) / 10,
    };
};

const present = (p) => ({ id: p.id, name: p.name, connection_id: p.connection_id, channel_id: p.channel_id, workspace_id: p.workspace_id, created_at: p.created_at });

exports.list = handler(async (req, res) => {
    const rows = await db.MediaResearchProject.findAll({ where: { user_id: me(req) }, order: [['created_at', 'DESC']] });
    const items = rows.length ? await db.MediaResearchProjectItem.findAll({ where: { project_id: { [Op.in]: rows.map((r) => r.id) } }, raw: true }) : [];
    const conns = await db.MediaResearchConnection.findAll({ where: { user_id: me(req) }, attributes: ['id', 'title'], raw: true });
    return sendSuccess(req, res, {
        limit: limitFor(await plans.planFor(me(req))),
        items: rows.map((p) => ({
            ...present(p), own_title: conns.find((c) => c.id === p.connection_id)?.title ?? null,
            keywords: items.filter((i) => i.project_id === p.id && i.kind === 'keyword').length, competitors: items.filter((i) => i.project_id === p.id && i.kind === 'competitor').length,
        })),
    });
});

exports.create = handler(async (req, res) => {
    const body = parse(fields.required({ name: true }), req.body);
    const plan = await plans.planFor(me(req)); const max = limitFor(plan);
    if ((await db.MediaResearchProject.count({ where: { user_id: me(req) } })) >= max) throw new AppError('LIMIT', `The ${plan.name} plan allows ${max} project${max === 1 ? '' : 's'}. Upgrade for more.`, 403);
    await own.connection(me(req), body.connection_id); await own.tracked(me(req), body.channel_id); await own.workspace(me(req), body.workspace_id);
    const p = await db.MediaResearchProject.create({ ...body, user_id: me(req) });
    return sendSuccess(req, res, present(p), 201);
});

exports.update = handler(async (req, res) => {
    const p = await find(req); const body = parse(fields, req.body);
    if (body.connection_id !== undefined) await own.connection(me(req), body.connection_id);
    if (body.channel_id !== undefined) await own.tracked(me(req), body.channel_id);
    if (body.workspace_id !== undefined) await own.workspace(me(req), body.workspace_id);
    await p.update(body);
    return sendSuccess(req, res, present(p));
});

exports.remove = handler(async (req, res) => {
    const p = await find(req);
    await db.MediaResearchProjectItem.destroy({ where: { project_id: p.id } });
    await p.destroy();
    return sendSuccess(req, res, { removed: true });
});

const itemBody = z.object({ kind: z.enum(['keyword', 'competitor']), ref_id: z.number().int().positive() }).strict();

exports.addItem = handler(async (req, res) => {
    const p = await find(req); const { kind, ref_id } = parse(itemBody, req.body);
    if (kind === 'keyword') await own.saved(me(req), ref_id); else await own.tracked(me(req), ref_id);
    await db.MediaResearchProjectItem.findOrCreate({ where: { project_id: p.id, kind, ref_id }, defaults: { project_id: p.id, kind, ref_id } });
    return sendSuccess(req, res, { added: true }, 201);
});

exports.removeItem = handler(async (req, res) => {
    const p = await find(req); const { kind, ref_id } = parse(itemBody, req.body);
    await db.MediaResearchProjectItem.destroy({ where: { project_id: p.id, kind, ref_id } });
    return sendSuccess(req, res, { removed: true });
});

exports.detail = handler(async (req, res) => {
    const p = await find(req); const uid = me(req);
    const items = await db.MediaResearchProjectItem.findAll({ where: { project_id: p.id }, raw: true });
    const ids = (k) => items.filter((i) => i.kind === k).map((i) => i.ref_id);

    const conn = p.connection_id ? await db.MediaResearchConnection.findOne({ where: { id: p.connection_id, user_id: uid }, attributes: ['id', 'title', 'last_synced_at'], raw: true }) : null;
    const [tracked] = p.channel_id && !conn ? await staff.overview([p.channel_id]) : [];
    const own_channel = conn ? { kind: 'connected', id: conn.id, title: conn.title, last_synced_at: conn.last_synced_at, ...(await ownNumbers(conn.id)) }
        : tracked ? { kind: 'tracked', id: tracked.id, title: tracked.title, subs: tracked.subs, views_30d: tracked.views_30d, uploads_30d: tracked.uploads_30d, typical_views: tracked.typical_views, checked_at: tracked.checked_at } : null;

    const saved = ids('keyword').length ? await db.MediaResearchSaved.findAll({ where: { id: { [Op.in]: ids('keyword') }, user_id: uid }, raw: true }) : [];
    const checks = saved.length ? await db.MediaResearchSavedCheck.findAll({ where: { saved_id: { [Op.in]: saved.map((s) => s.id) } }, order: [['checked_at', 'DESC']], raw: true }) : [];
    const keywords = saved.map((s) => {
        const mine = checks.filter((c) => c.saved_id === s.id);
        return { id: s.id, q: s.q, region: s.region, language: s.language, score: mine[0]?.score ?? null, previous: mine[1]?.score ?? null, checked_at: mine[0]?.checked_at ?? null };
    });
    const scored = keywords.filter((k) => k.score != null);

    const rivalIds = ids('competitor');
    const linked = rivalIds.length ? (await db.MediaResearchUserTrack.findAll({ where: { user_id: uid, channel_id: { [Op.in]: rivalIds } }, attributes: ['channel_id'], raw: true })).map((l) => l.channel_id) : [];
    const competitors = linked.length ? (await staff.overview(linked)).map(({ revenue, ...rest }) => rest) : [];

    let workspace = null;
    if (p.workspace_id && (await db.MediaResearchMember.count({ where: { workspace_id: p.workspace_id, user_id: uid } }))) {
        const ws = await db.MediaResearchWorkspace.findByPk(p.workspace_id, { raw: true });
        const rows = await db.MediaResearchContent.findAll({ where: { workspace_id: p.workspace_id, is_template: false }, attributes: ['status'], raw: true });
        const by = {}; for (const r of rows) by[r.status] = (by[r.status] ?? 0) + 1;
        workspace = { id: ws.id, name: ws.name, items: rows.length, by_status: by };
    }
    return sendSuccess(req, res, {
        ...present(p), own_channel, workspace, competitors,
        keywords: { items: keywords, average: scored.length ? Math.round(scored.reduce((n, k) => n + k.score, 0) / scored.length) : null },
    });
});

exports.erase = async (userId) => {
    const ids = (await db.MediaResearchProject.findAll({ where: { user_id: userId }, attributes: ['id'], raw: true })).map((r) => r.id);
    if (ids.length) await db.MediaResearchProjectItem.destroy({ where: { project_id: { [Op.in]: ids } } });
    await db.MediaResearchProject.destroy({ where: { user_id: userId } });
};

exports.exportRows = async (userId) => {
    const projects = await db.MediaResearchProject.findAll({ where: { user_id: userId }, attributes: ['id', 'name', 'connection_id', 'channel_id', 'workspace_id', 'created_at'], raw: true });
    const items = projects.length ? await db.MediaResearchProjectItem.findAll({ where: { project_id: { [Op.in]: projects.map((p) => p.id) } }, attributes: ['project_id', 'kind', 'ref_id'], raw: true }) : [];
    return projects.map((p) => ({ ...p, items: items.filter((i) => i.project_id === p.id).map(({ kind, ref_id }) => ({ kind, ref_id })) }));
};
