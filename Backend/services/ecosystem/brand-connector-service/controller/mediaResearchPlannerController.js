'use strict';
// The creator workspace: content planner (ideas to published), library, calendar, team roles, approvals, comments, reminders and a report.
// Access is by workspace membership only. A person who is not a member gets "not found", never "forbidden", so ids reveal nothing.
const crypto = require('crypto');
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const rules = require('../service/researchPlanner');
const plans = require('../service/researchPlans');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const me = (req) => String(req.auth.userId);
const parse = (schema, value) => { const p = schema.safeParse(value); if (!p.success) throw invalid(p); return p.data; };
const verified = (req) => { if (req.auth.emailVerified !== true) throw new AppError('EMAIL_NOT_VERIFIED', 'Please verify your email address first.', 403); };
const today = () => new Date().toISOString().slice(0, 10);
const noTags = (max) => z.string().max(max).regex(/^[^<>]*$/, 'Remove the < and > characters');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d)), 'Not a real date');

const ownerPlan = async (ws) => plans.planFor(ws.owner_id);

/** The caller's membership in a workspace, or 404. */
const enter = async (req, workspaceId, action) => {
    const ws = await db.MediaResearchWorkspace.findByPk(workspaceId);
    const m = ws && (await db.MediaResearchMember.findOne({ where: { workspace_id: ws.id, user_id: me(req) } }));
    if (!ws || !m) throw notFound('Workspace');
    if (action && !rules.can(m.role, action)) throw new AppError('FORBIDDEN', 'Your role in this workspace does not allow that.', 403);
    return { ws, role: m.role, member: m };
};
const enterItem = async (req, action) => {
    const item = await db.MediaResearchContent.findByPk(idOf(req));
    if (!item) throw notFound('Item');
    return { item, ...(await enter(req, item.workspace_id, action)) };
};

const ensurePersonal = async (userId) => {
    const have = await db.MediaResearchWorkspace.findOne({ where: { owner_id: userId, personal: true } });
    if (have) return have;
    return db.sequelize.transaction(async (transaction) => {
        const ws = await db.MediaResearchWorkspace.create({ owner_id: userId, name: 'My workspace', personal: true }, { transaction });
        await db.MediaResearchMember.create({ workspace_id: ws.id, user_id: userId, role: 'owner', display_name: 'Me' }, { transaction });
        return ws;
    });
};

const names = async (workspaceId) => new Map((await db.MediaResearchMember.findAll({ where: { workspace_id: workspaceId } })).map((m) => [m.user_id, m.display_name]));
const itemView = (i, full = false) => ({
    id: i.id, workspace_id: i.workspace_id, title: i.title, kind: i.kind, status: i.status, is_template: i.is_template, due_on: i.due_on, publish_on: i.publish_on,
    published_on: i.published_on, published_url: i.published_url, assignee_id: i.assignee_id, approval: i.approval, tags: i.tags, connection_id: i.connection_id,
    has_script: Boolean(i.script), targets: i.targets, updated_at: i.updated_at, created_by: i.created_by,
    ...(full ? { notes: i.notes, script: i.script, description: i.description, checklist: i.checklist, approval_by: i.approval_by, approval_at: i.approval_at, created_at: i.created_at } : {}),
});

// ---- workspaces ----

exports.workspaces = handler(async (req, res) => {
    await ensurePersonal(me(req));
    const mine = await db.MediaResearchMember.findAll({ where: { user_id: me(req) } });
    const list = await db.MediaResearchWorkspace.findAll({ where: { id: mine.map((m) => m.workspace_id) }, order: [['personal', 'DESC'], ['created_at', 'ASC']] });
    const plan = await plans.planFor(me(req));
    const out = [];
    for (const ws of list) {
        out.push({
            id: ws.id, name: ws.name, personal: ws.personal, require_approval: ws.require_approval, role: mine.find((m) => m.workspace_id === ws.id).role,
            members: await db.MediaResearchMember.count({ where: { workspace_id: ws.id } }), items: await db.MediaResearchContent.count({ where: { workspace_id: ws.id, is_template: false } }),
        });
    }
    return sendSuccess(req, res, { items: out, limits: { workspaces: plan.workspaces, seats: plan.seats, items: plan.plannerItems } });
});

exports.createWorkspace = handler(async (req, res) => {
    verified(req);
    const { name, display_name: displayName } = parse(z.object({ name: noTags(80).trim().min(2), display_name: noTags(60).trim().min(1).default('Owner') }), req.body);
    const plan = await plans.planFor(me(req));
    const owned = await db.MediaResearchWorkspace.count({ where: { owner_id: me(req), personal: false } });
    if (owned + 1 >= plan.workspaces) throw new AppError('LIMIT', `The ${plan.name} plan allows ${plan.workspaces} workspace${plan.workspaces === 1 ? '' : 's'} (including your personal one). Upgrade to add more.`, 403);
    const ws = await db.sequelize.transaction(async (transaction) => {
        const w = await db.MediaResearchWorkspace.create({ owner_id: me(req), name }, { transaction });
        await db.MediaResearchMember.create({ workspace_id: w.id, user_id: me(req), role: 'owner', display_name: displayName }, { transaction });
        return w;
    });
    return sendSuccess(req, res, { id: ws.id, name: ws.name }, 201);
});

exports.settings = handler(async (req, res) => {
    const { ws } = await enter(req, idOf(req), 'manage');
    const d = parse(z.object({ name: noTags(80).trim().min(2).optional(), require_approval: z.boolean().optional() }).strict(), req.body);
    await ws.update(d);
    return sendSuccess(req, res, { id: ws.id, name: ws.name, require_approval: ws.require_approval });
});
exports.removeWorkspace = handler(async (req, res) => {
    const { ws } = await enter(req, idOf(req), 'manage');
    if (ws.personal) throw new AppError('CONFLICT', 'Your personal workspace cannot be deleted. Delete its items instead.', 409);
    await removeWorkspaceRows(ws.id);
    return sendSuccess(req, res, { removed: true });
});
const removeWorkspaceRows = (workspaceId) => db.sequelize.transaction(async (transaction) => {
    const ids = (await db.MediaResearchContent.findAll({ where: { workspace_id: workspaceId }, attributes: ['id'], transaction })).map((i) => i.id);
    if (ids.length) await db.MediaResearchComment.destroy({ where: { content_id: ids }, transaction });
    await db.MediaResearchContent.destroy({ where: { workspace_id: workspaceId }, transaction });
    await db.MediaResearchInvite.destroy({ where: { workspace_id: workspaceId }, transaction });
    await db.MediaResearchMember.destroy({ where: { workspace_id: workspaceId }, transaction });
    await db.MediaResearchWorkspace.destroy({ where: { id: workspaceId }, transaction });
});

// ---- team ----

exports.members = handler(async (req, res) => {
    const { ws, role } = await enter(req, idOf(req));
    const rows = await db.MediaResearchMember.findAll({ where: { workspace_id: ws.id }, order: [['created_at', 'ASC']] });
    return sendSuccess(req, res, { your_role: role, items: rows.map((m) => ({ user_id: m.user_id, display_name: m.display_name, role: m.role, you: m.user_id === me(req) })) });
});
exports.rename = handler(async (req, res) => {
    const { member } = await enter(req, idOf(req));
    const { display_name: n } = parse(z.object({ display_name: noTags(60).trim().min(1) }), req.body);
    await member.update({ display_name: n });
    return sendSuccess(req, res, { display_name: n });
});
exports.invite = handler(async (req, res) => {
    verified(req);
    const { ws } = await enter(req, idOf(req), 'manage');
    const { role } = parse(z.object({ role: z.enum(['editor', 'reviewer', 'viewer']) }), req.body);
    const plan = await ownerPlan(ws);
    if (ws.personal) throw new AppError('CONFLICT', 'Create a team workspace to invite people. Your personal workspace is just for you.', 409);
    const seatsUsed = await db.MediaResearchMember.count({ where: { workspace_id: ws.id } });
    if (seatsUsed >= plan.seats) throw new AppError('LIMIT', `The ${plan.name} plan allows ${plan.seats} people per workspace. Upgrade to add more.`, 403);
    const code = crypto.randomBytes(18).toString('base64url');
    await db.MediaResearchInvite.create({ workspace_id: ws.id, code, role, created_by: me(req), expires_at: new Date(Date.now() + 7 * 86_400_000) });
    const base = (process.env.RESEARCH_SITE_URL || 'https://research.baalvion.com').replace(/\/$/, '');
    return sendSuccess(req, res, { code, link: `${base}/workspace?join=${code}`, role, expires_in_days: 7 }, 201);
});
exports.join = handler(async (req, res) => {
    verified(req);
    const { code, display_name: displayName } = parse(z.object({ code: z.string().trim().min(10).max(40), display_name: noTags(60).trim().min(1) }), req.body);
    const bad = () => new AppError('NOT_FOUND', 'That invitation is not valid or has expired.', 404);
    const inv = await db.MediaResearchInvite.findOne({ where: { code } });
    if (!inv || inv.used_at || new Date(inv.expires_at).getTime() < Date.now()) throw bad();
    const ws = await db.MediaResearchWorkspace.findByPk(inv.workspace_id);
    if (!ws) throw bad();
    if (await db.MediaResearchMember.findOne({ where: { workspace_id: ws.id, user_id: me(req) } })) throw new AppError('CONFLICT', 'You are already in this workspace.', 409);
    const plan = await ownerPlan(ws);
    if ((await db.MediaResearchMember.count({ where: { workspace_id: ws.id } })) >= plan.seats) throw new AppError('LIMIT', 'This workspace is full.', 403);
    await db.sequelize.transaction(async (transaction) => {
        // One use only: the update succeeds for exactly one request.
        const [n] = await db.MediaResearchInvite.update({ used_by: me(req), used_at: new Date() }, { where: { id: inv.id, used_at: null }, transaction });
        if (!n) throw bad();
        await db.MediaResearchMember.create({ workspace_id: ws.id, user_id: me(req), role: inv.role, display_name: displayName }, { transaction });
    });
    return sendSuccess(req, res, { workspace_id: ws.id, name: ws.name, role: inv.role });
});
exports.setRole = handler(async (req, res) => {
    const { ws } = await enter(req, idOf(req), 'manage');
    const { role } = parse(z.object({ role: z.enum(['editor', 'reviewer', 'viewer']) }), req.body);
    const target = String(req.params.userId);
    if (target === ws.owner_id) throw new AppError('CONFLICT', 'The owner\'s role cannot be changed.', 409);
    const m = await db.MediaResearchMember.findOne({ where: { workspace_id: ws.id, user_id: target } });
    if (!m) throw notFound('Member');
    await m.update({ role });
    return sendSuccess(req, res, { user_id: target, role });
});
/** The owner removes someone, or a person leaves. Their assignments are cleared; their content stays with the workspace. */
exports.removeMember = handler(async (req, res) => {
    const { ws, role } = await enter(req, idOf(req));
    const target = String(req.params.userId);
    if (target !== me(req) && role !== 'owner') throw new AppError('FORBIDDEN', 'Only the owner can remove other people.', 403);
    if (target === ws.owner_id) throw new AppError('CONFLICT', 'The owner cannot leave. Delete the workspace instead.', 409);
    if (!(await db.MediaResearchMember.destroy({ where: { workspace_id: ws.id, user_id: target } }))) throw notFound('Member');
    await db.MediaResearchContent.update({ assignee_id: null }, { where: { workspace_id: ws.id, assignee_id: target } });
    return sendSuccess(req, res, { removed: true });
});

// ---- content ----

const checklist = z.array(z.object({ text: noTags(200).trim().min(1), done: z.boolean().default(false) })).max(30);
const targets = z.array(z.object({
    platform: z.enum(Object.keys(rules.PLATFORMS)), caption: noTags(2200).default(''), scheduled_for: date.optional(),
    status: z.enum(['planned', 'posted']).default('planned'), url: z.string().url().max(500).refine((u) => /^https?:\/\//.test(u), 'Use an http or https link').optional(),
})).max(8);
const fields = {
    title: noTags(200).trim().min(1), kind: z.enum(rules.KINDS), notes: noTags(5000).nullable(), script: z.string().max(60_000).nullable(), description: noTags(5000).nullable(),
    tags: z.array(noTags(40).trim().min(1)).max(20), checklist, targets, due_on: date.nullable(), publish_on: date.nullable(),
    assignee_id: z.string().max(64).nullable(), connection_id: z.number().int().positive().nullable(), published_url: z.string().url().max(500).refine((u) => /^https?:\/\//.test(u), 'Use an http or https link').nullable(),
};
const createSchema = z.object({ ...fields, title: fields.title, kind: fields.kind.default('video'), is_template: z.boolean().default(false), status: z.enum(rules.STATUSES).default('idea') }).partial({ notes: true, script: true, description: true, tags: true, checklist: true, targets: true, due_on: true, publish_on: true, assignee_id: true, connection_id: true, published_url: true });
const patchSchema = z.object(fields).partial().strict();

const checkRefs = async (req, ws, d) => {
    if (d.assignee_id && !(await db.MediaResearchMember.findOne({ where: { workspace_id: ws.id, user_id: d.assignee_id } }))) throw new AppError('VALIDATION_ERROR', 'The assignee must be a member of this workspace.', 400);
    if (d.connection_id && !(await db.MediaResearchConnection.findOne({ where: { id: d.connection_id, user_id: me(req) } }))) throw new AppError('VALIDATION_ERROR', 'That channel is not one of your connected channels.', 400);
};

exports.items = handler(async (req, res) => {
    const { ws } = await enter(req, idOf(req));
    const where = { workspace_id: ws.id };
    const q = req.query;
    if (['idea', 'scripting', 'production', 'review', 'scheduled', 'published', 'archived'].includes(q.status)) where.status = q.status;
    if (q.templates === '1') where.is_template = true; else if (q.templates !== 'all') where.is_template = false;
    if (q.assignee) where.assignee_id = String(q.assignee).slice(0, 64);
    if (q.scripts === '1') where.script = { [Op.ne]: null };
    if (/^\d{4}-\d{2}-\d{2}$/.test(q.from || '') && /^\d{4}-\d{2}-\d{2}$/.test(q.to || '')) where[Op.or] = [{ publish_on: { [Op.between]: [q.from, q.to] } }, { due_on: { [Op.between]: [q.from, q.to] } }];
    if (q.q) { const like = `%${String(q.q).replace(/[%_\\]/g, ' ').slice(0, 60)}%`; where.title = { [Op.iLike]: like }; }
    const rows = await db.MediaResearchContent.findAll({ where, order: [['updated_at', 'DESC']], limit: 500 });
    return sendSuccess(req, res, rows.map((i) => itemView(i)));
});

exports.create = handler(async (req, res) => {
    verified(req);
    const { ws } = await enter(req, idOf(req), 'edit');
    const d = parse(createSchema, req.body);
    const plan = await ownerPlan(ws);
    if ((await db.MediaResearchContent.count({ where: { workspace_id: ws.id } })) >= plan.plannerItems) throw new AppError('LIMIT', `This workspace has reached the ${plan.plannerItems} items allowed on the ${plan.name} plan.`, 403);
    await checkRefs(req, ws, d);
    if (d.is_template && d.status !== 'idea') throw new AppError('VALIDATION_ERROR', 'A template stays as an idea.', 400);
    const blocked = rules.moveBlocked({ workspace: ws, item: { ...d, approval: 'none' }, to: d.status });
    if (blocked && d.status !== 'idea') throw new AppError('CONFLICT', blocked, 409);
    const item = await db.MediaResearchContent.create({ ...d, workspace_id: ws.id, created_by: me(req), published_on: d.status === 'published' ? today() : null });
    return sendSuccess(req, res, itemView(item, true), 201);
});

exports.item = handler(async (req, res) => {
    const { item, ws, role } = await enterItem(req);
    const who = await names(ws.id);
    const comments = await db.MediaResearchComment.findAll({ where: { content_id: item.id }, order: [['created_at', 'ASC']], limit: 200 });
    return sendSuccess(req, res, { ...itemView(item, true), your_role: role, require_approval: ws.require_approval, comments: comments.map((c) => ({ id: c.id, by: who.get(c.user_id) || 'Former member', mine: c.user_id === me(req), kind: c.kind, body: c.body, at: c.created_at })) });
});

exports.update = handler(async (req, res) => {
    const { item, ws } = await enterItem(req, 'edit');
    const d = parse(patchSchema, req.body);
    await checkRefs(req, ws, d);
    const reset = rules.resetsApproval(item, d);
    await item.update({ ...d, ...(reset ? { approval: 'none', approval_by: null, approval_at: null } : {}) });
    return sendSuccess(req, res, { ...itemView(item, true), approval_reset: reset });
});

exports.move = handler(async (req, res) => {
    const { item, ws } = await enterItem(req, 'edit');
    const { status } = parse(z.object({ status: z.enum(rules.STATUSES) }), req.body);
    const why = rules.moveBlocked({ workspace: ws, item, to: status });
    if (why) throw new AppError('CONFLICT', why, 409);
    await item.update({ status, published_on: status === 'published' ? (item.published_on || today()) : item.published_on });
    return sendSuccess(req, res, itemView(item));
});

exports.approval = handler(async (req, res) => {
    const { item, role } = await enterItem(req);
    const { action, note } = parse(z.object({ action: z.enum(['request', 'approve', 'changes']), note: noTags(500).trim().optional() }), req.body);
    const step = rules.approvalStep({ role, item, action });
    if (step.error) throw new AppError(role === 'viewer' ? 'FORBIDDEN' : 'CONFLICT', step.error, role === 'viewer' || /Only/.test(step.error) ? 403 : 409);
    await db.sequelize.transaction(async (transaction) => {
        await item.update({ approval: step.approval, approval_by: action === 'request' ? null : me(req), approval_at: action === 'request' ? null : new Date() }, { transaction });
        const text = { request: 'Asked for approval', approve: 'Approved', changes: 'Asked for changes' }[action];
        await db.MediaResearchComment.create({ content_id: item.id, user_id: me(req), kind: 'approval', body: note ? `${text}: ${note}` : text }, { transaction });
    });
    return sendSuccess(req, res, itemView(item));
});

exports.comment = handler(async (req, res) => {
    const { item } = await enterItem(req, 'comment');
    const { body } = parse(z.object({ body: noTags(2000).trim().min(1) }), req.body);
    const c = await db.MediaResearchComment.create({ content_id: item.id, user_id: me(req), body });
    return sendSuccess(req, res, { id: c.id, body: c.body, at: c.created_at }, 201);
});

/** Copies an item (usually a template) into a fresh idea. Approval, dates and publishing details are not copied. */
exports.duplicate = handler(async (req, res) => {
    const { item, ws } = await enterItem(req, 'edit');
    const plan = await ownerPlan(ws);
    if ((await db.MediaResearchContent.count({ where: { workspace_id: ws.id } })) >= plan.plannerItems) throw new AppError('LIMIT', `This workspace has reached the ${plan.plannerItems} items allowed on the ${plan.name} plan.`, 403);
    const asTemplate = req.body && req.body.as_template === true;
    const copy = await db.MediaResearchContent.create({
        workspace_id: ws.id, created_by: me(req), title: item.is_template ? item.title : `${item.title} (copy)`.slice(0, 200), kind: item.kind, is_template: asTemplate,
        notes: item.notes, script: item.script, description: item.description, tags: item.tags, checklist: (item.checklist || []).map((c) => ({ ...c, done: false })),
        targets: (item.targets || []).map((t) => ({ platform: t.platform, caption: t.caption, status: 'planned' })),
    });
    return sendSuccess(req, res, itemView(copy, true), 201);
});

exports.remove = handler(async (req, res) => {
    const { item } = await enterItem(req, 'edit');
    await db.sequelize.transaction(async (transaction) => {
        await db.MediaResearchComment.destroy({ where: { content_id: item.id }, transaction });
        await item.destroy({ transaction });
    });
    return sendSuccess(req, res, { removed: true });
});

// ---- reminders, platforms, report ----

exports.reminders = handler(async (req, res) => {
    const mine = (await db.MediaResearchMember.findAll({ where: { user_id: me(req) } })).map((m) => m.workspace_id);
    if (!mine.length) return sendSuccess(req, res, { today: today(), items: [] });
    const rows = await db.MediaResearchContent.findAll({
        where: { workspace_id: mine, is_template: false, status: { [Op.notIn]: ['published', 'archived'] }, [Op.or]: [{ assignee_id: me(req) }, { assignee_id: null, created_by: me(req) }] },
        limit: 500,
    });
    return sendSuccess(req, res, { today: today(), note: 'Reminders appear here when you open the site. Email reminders are not switched on.', items: rules.reminders(rows.map((r) => r.get({ plain: true })), today()) });
});

exports.platforms = handler(async (req, res) => sendSuccess(req, res, {
    note: 'No platform can be published to from here yet. Plans, captions and dates are saved, and you mark a post as posted yourself. Nothing is ever shown as published unless you say so.',
    items: rules.capabilities(),
}));

exports.report = handler(async (req, res) => {
    const { ws } = await enter(req, idOf(req));
    const days = Math.min(365, Math.max(7, Number(req.query.days) || 30));
    const rows = await db.MediaResearchContent.findAll({ where: { workspace_id: ws.id } });
    const out = rules.report(rows.map((r) => r.get({ plain: true })), { today: today(), days });
    // Real channel numbers, only for the caller's own connected channels.
    const conns = await db.MediaResearchConnection.findAll({ where: { user_id: me(req) }, attributes: ['id', 'title'] });
    const since = new Date(Date.now() - 28 * 86_400_000).toISOString().slice(0, 10);
    const channels = [];
    for (const c of conns) {
        const d = await db.MediaResearchConnectionDay.findAll({ where: { connection_id: c.id, day: { [Op.gte]: since } }, raw: true });
        channels.push({ title: c.title, days_with_data: d.length, views_28d: d.reduce((a, r) => a + Number(r.views), 0), subs_net_28d: d.reduce((a, r) => a + r.subs_gained - r.subs_lost, 0) });
    }
    return sendSuccess(req, res, { ...out, channels, note: 'Counts come from the items in this workspace. Channel numbers come from YouTube Analytics for channels you connected, and are shown only where data was synced.' });
});

exports.plan30 = handler(async (req, res) => {
    const { ws } = await enter(req, idOf(req));
    const rows = await db.MediaResearchContent.findAll({ where: { workspace_id: ws.id, tags: { [Op.contains]: ['plan30'] } }, limit: 500 });
    const start = /^\d{4}-\d{2}-\d{2}$/.test(req.query.start || '') ? req.query.start : undefined;
    const out = rules.plan30Progress(rows.map((r) => r.get({ plain: true })), { today: today(), start });
    return sendSuccess(req, res, { ...out, weeks: out.weeks.map((w) => ({ week: w.week, items: w.items.map((i) => itemView(i)) })) });
});

exports.enterWorkspace = enter;
exports.ownerPlan = ownerPlan;

// ---- erase (used by the account's "delete everything") ----
exports.erase = async (userId) => {
    const owned = await db.MediaResearchWorkspace.findAll({ where: { owner_id: userId } });
    for (const ws of owned) await removeWorkspaceRows(ws.id);
    await db.MediaResearchMember.destroy({ where: { user_id: userId } });
    await db.MediaResearchContent.update({ assignee_id: null }, { where: { assignee_id: userId } });
    await db.MediaResearchContent.update({ created_by: 'deleted' }, { where: { created_by: userId } });
    await db.MediaResearchComment.update({ user_id: 'deleted', body: '[removed]' }, { where: { user_id: userId } });
    await db.MediaResearchInvite.destroy({ where: { created_by: userId } });
};
exports.exportRows = async (userId) => {
    const owned = await db.MediaResearchWorkspace.findAll({ where: { owner_id: userId }, raw: true });
    const items = owned.length ? await db.MediaResearchContent.findAll({ where: { workspace_id: owned.map((w) => w.id) }, raw: true }) : [];
    return owned.map((w) => ({ name: w.name, personal: w.personal, items: items.filter((i) => i.workspace_id === w.id).map(({ id, workspace_id, ...rest }) => rest) }));
};
