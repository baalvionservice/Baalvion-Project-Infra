'use strict';
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const { findPage } = require('../utils/page');
const audit = require('../service/audit');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const KINDS = ['video', 'short', 'podcast', 'livestream', 'music', 'photo', 'article', 'campaign', 'other'];
const STAGES = ['idea', 'writing', 'pre_production', 'filming', 'editing', 'review', 'scheduled', 'published', 'cancelled'];
const PLATFORMS = ['youtube', 'instagram', 'facebook', 'tiktok', 'x', 'spotify', 'website', 'other'];
const FINISHED = ['published', 'cancelled'];
const BOARD_LIMIT = 500;

// An empty form field means "clear this".
const blank = (schema) => z.union([z.literal('').transform(() => null), z.null(), schema]).optional();
const reference = blank(z.coerce.number().int().positive());
const date = blank(z.string().date());

const fields = {
    title: z.string().trim().min(2).max(160),
    kind: z.enum(KINDS),
    priority: z.enum(['low', 'normal', 'high']).optional(),
    platform: blank(z.enum(PLATFORMS)),
    owner_staff_id: reference,
    creator_id: reference,
    due_date: date,
    publish_at: blank(z.string().datetime({ offset: true })),
    published_url: blank(z.string().trim().url().max(500).regex(/^https?:\/\//i)),
    notes: blank(z.string().trim().max(5000)),
};
const createSchema = z.object(fields);
const updateSchema = z.object({ ...fields, status: z.enum(STAGES) }).partial()
    .refine((d) => Object.values(d).some((v) => v !== undefined), 'Nothing to change');
const taskSchema = z.object({ title: z.string().trim().min(2).max(160), assignee_staff_id: reference, due_date: date });
const taskUpdateSchema = z.object({ done: z.boolean().optional(), title: fields.title.optional(), assignee_staff_id: reference, due_date: date })
    .refine((d) => Object.values(d).some((v) => v !== undefined), 'Nothing to change');

const parse = (schema, value) => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw invalid(parsed);
    return parsed.data;
};
const conflict = (message) => new AppError('CONFLICT', message, 409);
const defined = (data) => Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));

const checkReferences = async ({ owner_staff_id: owner, assignee_staff_id: assignee, creator_id: creator }) => {
    const staffId = owner || assignee;
    if (staffId && !(await db.StaffMember.findOne({ where: { id: staffId, active: true } }))) throw conflict('That team member no longer has access');
    if (creator && !(await db.MediaCreator.findByPk(creator))) throw notFound('Creator');
};

/** Adds the owner and creator names, and how many tasks are done. */
const describe = async (rows) => {
    const [staff, creators, tasks] = await Promise.all([
        db.StaffMember.findAll({ where: { id: rows.map((r) => r.owner_staff_id).filter(Boolean) } }),
        db.MediaCreator.findAll({ where: { id: rows.map((r) => r.creator_id).filter(Boolean) } }),
        db.MediaProductionTask.findAll({ where: { production_id: rows.map((r) => r.id) }, attributes: ['production_id', 'done_at'], raw: true }),
    ]);
    const staffNames = new Map(staff.map((s) => [s.id, s.display_name]));
    const creatorNames = new Map(creators.map((c) => [c.id, c.display_name]));
    const totals = new Map();
    for (const task of tasks) {
        const count = totals.get(task.production_id) || { total: 0, done: 0 };
        count.total += 1;
        if (task.done_at) count.done += 1;
        totals.set(task.production_id, count);
    }
    return rows.map((r) => ({
        ...r.toJSON(),
        owner_name: staffNames.get(r.owner_staff_id) || null,
        creator_name: creatorNames.get(r.creator_id) || null,
        tasks_total: totals.get(r.id)?.total || 0,
        tasks_done: totals.get(r.id)?.done || 0,
    }));
};

const find = async (id) => {
    const row = await db.MediaProduction.findByPk(id);
    if (!row) throw notFound('Production');
    return row;
};

exports.list = handler(async (req, res) => {
    const where = KINDS.includes(req.query.kind) ? { kind: req.query.kind } : {};
    return sendSuccess(req, res, await describe(await findPage(req, res, db.MediaProduction, { where, search: ['title'] })));
});

/** Everything still in progress, soonest deadline first. */
exports.board = handler(async (req, res) => {
    const rows = await db.MediaProduction.findAll({
        where: { status: { [Op.notIn]: FINISHED } },
        order: [['due_date', 'ASC NULLS LAST'], ['id', 'ASC']],
        limit: BOARD_LIMIT,
    });
    return sendSuccess(req, res, await describe(rows));
});

/** Deadlines and publish dates that fall near one month. */
exports.calendar = handler(async (req, res) => {
    const month = parse(z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), req.query.month);
    const [year, number] = month.split('-').map(Number);
    // A few days either side, so the viewer's timezone cannot drop an entry at the edges.
    const from = new Date(Date.UTC(year, number - 1, -1));
    const to = new Date(Date.UTC(year, number, 2));
    const rows = await db.MediaProduction.findAll({
        where: {
            status: { [Op.ne]: 'cancelled' },
            [Op.or]: [
                { publish_at: { [Op.gte]: from, [Op.lt]: to } },
                { due_date: { [Op.gte]: from.toISOString().slice(0, 10), [Op.lt]: to.toISOString().slice(0, 10) } },
            ],
        },
        order: [['id', 'ASC']],
        limit: BOARD_LIMIT,
    });
    return sendSuccess(req, res, await describe(rows));
});

exports.people = handler(async (req, res) => {
    const rows = await db.StaffMember.findAll({ where: { active: true }, attributes: ['id', 'display_name'], order: [['display_name', 'ASC']] });
    return sendSuccess(req, res, rows);
});

exports.read = handler(async (req, res) => {
    const row = await find(idOf(req));
    const [described] = await describe([row]);
    const tasks = await db.MediaProductionTask.findAll({ where: { production_id: row.id }, order: [['id', 'ASC']] });
    return sendSuccess(req, res, { ...described, tasks });
});

exports.create = handler(async (req, res) => {
    const data = defined(parse(createSchema, req.body));
    await checkReferences(data);
    const row = await db.sequelize.transaction(async (t) => {
        const created = await db.MediaProduction.create({ ...data, created_by: String(req.auth.userId) }, { transaction: t });
        await audit.record(req, { action: 'production.created', targetType: 'production', targetId: created.id, after: { title: created.title, kind: created.kind } }, t);
        return created;
    });
    return sendSuccess(req, res, row, 201);
});

exports.update = handler(async (req, res) => {
    const changes = defined(parse(updateSchema, req.body));
    const row = await find(idOf(req));
    // Only what is being set now is checked, so a departed owner does not freeze the record.
    await checkReferences(changes);
    const next = { ...row.toJSON(), ...changes };
    if (next.status === 'scheduled' && !next.publish_at) throw conflict('Set a publish date before scheduling');
    if (next.status === 'published' && !next.published_url) throw conflict('Add the published link before marking as published');
    await db.sequelize.transaction(async (t) => {
        const before = Object.fromEntries(Object.keys(changes).map((k) => [k, row[k]]));
        await row.update(changes, { transaction: t });
        // Long notes would bloat the log; record only that they changed.
        const logged = (values) => (values.notes === undefined ? values : { ...values, notes: '(notes changed)' });
        await audit.record(req, { action: 'production.updated', targetType: 'production', targetId: row.id, before: logged(before), after: logged(changes) }, t);
    });
    return sendSuccess(req, res, row);
});

exports.addTask = handler(async (req, res) => {
    const data = defined(parse(taskSchema, req.body));
    const production = await find(idOf(req));
    await checkReferences(data);
    const task = await db.sequelize.transaction(async (t) => {
        const created = await db.MediaProductionTask.create({ ...data, production_id: production.id }, { transaction: t });
        await audit.record(req, { action: 'production.task_added', targetType: 'production', targetId: production.id, after: { task: created.title } }, t);
        return created;
    });
    return sendSuccess(req, res, task, 201);
});

exports.updateTask = handler(async (req, res) => {
    const { done, ...rest } = parse(taskUpdateSchema, req.body);
    const task = await db.MediaProductionTask.findByPk(idOf(req));
    if (!task) throw notFound('Task');
    const changes = defined(rest);
    await checkReferences(changes);
    if (done !== undefined) changes.done_at = done ? task.done_at || new Date() : null;
    await db.sequelize.transaction(async (t) => {
        await task.update(changes, { transaction: t });
        await audit.record(req, { action: 'production.task_updated', targetType: 'production', targetId: task.production_id, after: { task: task.title, done: Boolean(task.done_at) } }, t);
    });
    return sendSuccess(req, res, task);
});
