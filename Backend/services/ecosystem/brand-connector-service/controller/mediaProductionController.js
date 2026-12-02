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
const RELEASED = ['scheduled', 'published'];
// A change to any of these means the approver has not seen what would go out.
const REVIEWED = ['title', 'kind', 'company_channel_id', 'description', 'tags', 'synthetic', 'review_url'];

// An empty form field means "clear this".
const blank = (schema) => z.union([z.literal('').transform(() => null), z.null(), schema]).optional();
const reference = blank(z.coerce.number().int().positive());
const date = blank(z.string().date());

const link = blank(z.string().trim().url().max(500).regex(/^https?:\/\//i));
const yesNo = blank(z.union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')]));
// Browsers send line breaks as CRLF; one stored form keeps an unchanged text unchanged.
// YouTube refuses angle brackets.
const description = blank(z.string().transform((v) => v.replace(/\r\n/g, '\n').trim())
    .pipe(z.string().max(5000).regex(/^[^<>]*$/, 'Remove the < and > characters')));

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
    company_channel_id: reference,
    description,
    tags: blank(z.string().trim().max(480)),
    synthetic: yesNo,
    review_url: link,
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

const checkReferences = async ({ owner_staff_id: owner, assignee_staff_id: assignee, creator_id: creator, company_channel_id: channel }) => {
    if (channel && !(await db.MediaCompanyChannel.findOne({ where: { id: channel, active: true } }))) throw conflict('That company channel is not active');
    const staffId = owner || assignee;
    if (staffId && !(await db.StaffMember.findOne({ where: { id: staffId, active: true } }))) throw conflict('That team member no longer has access');
    if (creator && !(await db.MediaCreator.findByPk(creator))) throw notFound('Creator');
};

/** Adds the owner and creator names, and how many tasks are done. */
const describe = async (rows) => {
    const [staff, creators, tasks, channels] = await Promise.all([
        db.StaffMember.findAll({ where: { id: rows.flatMap((r) => [r.owner_staff_id, r.approved_by_staff_id]).filter(Boolean) } }),
        db.MediaCreator.findAll({ where: { id: rows.map((r) => r.creator_id).filter(Boolean) } }),
        db.MediaProductionTask.findAll({ where: { production_id: rows.map((r) => r.id) }, attributes: ['production_id', 'done_at'], raw: true }),
        db.MediaCompanyChannel.findAll({ where: { id: rows.map((r) => r.company_channel_id).filter(Boolean) } }),
    ]);
    const channelNames = new Map(channels.map((c) => [c.id, c.name]));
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
        channel_name: channelNames.get(r.company_channel_id) || null,
        approved_by_name: staffNames.get(r.approved_by_staff_id) || null,
        tasks_total: totals.get(r.id)?.total || 0,
        tasks_done: totals.get(r.id)?.done || 0,
    }));
};

const BOTH = 'A video is either ours or a creator\'s, not both';

// Whoever has owned a video had a hand in it, so reassigning it cannot free them to approve it.
const involved = async (known, staffIds) => {
    const ids = staffIds.filter(Boolean);
    const people = ids.length ? await db.StaffMember.findAll({ where: { id: ids }, attributes: ['user_id'] }) : [];
    return [...new Set([...known, ...people.map((p) => p.user_id)])];
};

const find = async (id) => {
    const row = await db.MediaProduction.findByPk(id);
    if (!row) throw notFound('Production');
    return row;
};

exports.list = handler(async (req, res) => {
    const where = KINDS.includes(req.query.kind) ? { kind: req.query.kind } : {};
    const channel = Number(req.query.company_channel_id);
    if (Number.isInteger(channel) && channel > 0) where.company_channel_id = channel;
    const sortable = ['title', 'kind', 'status', 'due_date', 'publish_at'];
    return sendSuccess(req, res, await describe(await findPage(req, res, db.MediaProduction, { where, search: ['title'], sortable })));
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

const UPCOMING_DAYS = 14;
const GAP_DAYS = 7;
const DAY_MS = 86_400_000;
const PRIORITY = { high: 0, normal: 1, low: 2 };

/**
 * What the team needs to schedule: videos in Review that can be scheduled now, company videos
 * still waiting for approval, what is already booked, and which channels have nothing booked soon.
 * Read-only, so anyone who may see production may see it.
 */
exports.toSchedule = handler(async (req, res) => {
    const now = new Date();
    const horizon = new Date(now.getTime() + UPCOMING_DAYS * DAY_MS);
    const [inReview, booked, channels] = await Promise.all([
        db.MediaProduction.findAll({ where: { status: 'review' }, order: [['due_date', 'ASC NULLS LAST'], ['id', 'ASC']], limit: BOARD_LIMIT }),
        db.MediaProduction.findAll({
            where: { status: 'scheduled', publish_at: { [Op.gte]: now, [Op.lt]: horizon } },
            order: [['publish_at', 'ASC'], ['id', 'ASC']],
            limit: BOARD_LIMIT,
        }),
        db.MediaCompanyChannel.findAll({ where: { active: true }, order: [['name', 'ASC']] }),
    ]);
    // High priority first, then the nearest deadline (already the database order).
    const review = (await describe(inReview)).sort((a, b) => (PRIORITY[a.priority] ?? 1) - (PRIORITY[b.priority] ?? 1));
    const upcoming = await describe(booked);
    // Only company videos need an approval; a creator's video is ready as soon as it is in Review.
    const needsApproval = (p) => p.company_channel_id && !p.approved_at;
    const gapEnd = now.getTime() + GAP_DAYS * DAY_MS;
    return sendSuccess(req, res, {
        ready: review.filter((p) => !needsApproval(p)),
        awaiting_approval: review.filter(needsApproval),
        upcoming,
        channels: channels.map((c) => {
            const next = upcoming.filter((p) => p.company_channel_id === c.id);
            return {
                id: c.id,
                name: c.name,
                next_publish_at: next[0]?.publish_at ?? null,
                booked_this_week: next.filter((p) => new Date(p.publish_at).getTime() < gapEnd).length,
                waiting: review.filter((p) => p.company_channel_id === c.id && !needsApproval(p)).length,
            };
        }),
    });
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
    if (data.company_channel_id && data.creator_id) throw conflict(BOTH);
    await checkReferences(data);
    const row = await db.sequelize.transaction(async (t) => {
        const author = String(req.auth.userId);
        const authors = await involved([author], [data.owner_staff_id]);
        const created = await db.MediaProduction.create({ ...data, created_by: author, authors }, { transaction: t });
        await audit.record(req, { action: 'production.created', targetType: 'production', targetId: created.id, after: { title: created.title, kind: created.kind } }, t);
        return created;
    });
    return sendSuccess(req, res, row, 201);
});

exports.update = handler(async (req, res) => {
    const changes = defined(parse(updateSchema, req.body));
    const current = await find(idOf(req));
    // Only what is being set now is checked, so a departed owner or paused channel does not freeze the record.
    await checkReferences({ ...changes, company_channel_id: changes.company_channel_id === current.company_channel_id ? null : changes.company_channel_id });
    // The row is locked so an approval cannot cross with an edit.
    const row = await db.sequelize.transaction(async (t) => {
        const locked = await db.MediaProduction.findByPk(current.id, { transaction: t, lock: t.LOCK.UPDATE });
        const next = { ...locked.toJSON(), ...changes };
        if (next.status === 'scheduled' && !next.publish_at) throw conflict('Set a publish date before scheduling');
        if (next.status === 'published' && !next.published_url) throw conflict('Add the published link before marking as published');
        if (next.company_channel_id && next.creator_id) throw conflict(BOTH);

        const writes = { ...changes };
        const edited = REVIEWED.some((k) => changes[k] !== undefined && (changes[k] ?? null) !== (locked[k] ?? null));
        if (edited && locked.approved_at) Object.assign(writes, { approved_at: null, approved_by_staff_id: null });
        const approved = locked.approved_at && !edited;
        const author = String(req.auth.userId);
        const reassigned = changes.owner_staff_id !== undefined && changes.owner_staff_id !== locked.owner_staff_id;
        if (edited || reassigned) {
            const known = edited ? [...locked.authors, author] : locked.authors;
            const authors = await involved(known, reassigned ? [locked.owner_staff_id, changes.owner_staff_id] : []);
            if (authors.join() !== locked.authors.join()) writes.authors = authors;
        }
        // Checked when a video moves into release or is altered there, so older records stay editable.
        if (next.company_channel_id && RELEASED.includes(next.status) && !approved && (edited || !RELEASED.includes(locked.status))) {
            throw conflict(edited && RELEASED.includes(locked.status)
                ? 'Move this back to Review before changing it, then have it approved again'
                : 'This company video needs approval before it can be scheduled or published');
        }

        const before = Object.fromEntries(Object.keys(writes).map((k) => [k, locked[k]]));
        await locked.update(writes, { transaction: t });
        // Long text would bloat the log; record only that it changed.
        const logged = (values) => Object.fromEntries(Object.entries(values).map(([k, v]) => [k, ['notes', 'description'].includes(k) ? `(${k} changed)` : v]));
        await audit.record(req, { action: 'production.updated', targetType: 'production', targetId: locked.id, before: logged(before), after: logged(writes) }, t);
        return locked;
    });
    return sendSuccess(req, res, row);
});

const approvalSchema = z.object({ approved: z.boolean(), watched: z.boolean().optional(), updated_at: z.string().datetime({ offset: true }) });

/** What still stops a company video from being approved. */
const missingForApproval = (row, channel) => [
    !channel && 'choose a company channel',
    channel && !channel.active && 'the channel is paused',
    channel && channel.made_for_kids === null && 'set "made for kids" on the channel',
    !row.description && 'write the description',
    row.synthetic === null && 'answer the altered or synthetic content question',
    !row.review_url && 'add the link where the video can be watched',
    ['published', 'cancelled'].includes(row.status) && 'it is already published or cancelled',
].filter(Boolean);

exports.approve = handler(async (req, res) => {
    const { approved, watched, updated_at: seen } = parse(approvalSchema, req.body);
    const { id } = await find(idOf(req));
    // A super admin from the identity token may have no staff row; the audit log still names them.
    const approver = await db.StaffMember.findOne({ where: { user_id: String(req.auth.userId) } });
    const row = await db.sequelize.transaction(async (t) => {
        const locked = await db.MediaProduction.findByPk(id, { transaction: t, lock: t.LOCK.UPDATE });
        // The approver must have been looking at the version that is stored now.
        if (new Date(seen).getTime() !== new Date(locked.toJSON().updatedAt ?? locked.toJSON().updated_at).getTime()) {
            throw conflict('This video changed while you were reviewing it. Reload and check it again');
        }
        if (approved) {
            const me = String(req.auth.userId);
            if (locked.created_by === me || locked.authors.includes(me) || (approver && locked.owner_staff_id === approver.id)) {
                throw new AppError('FORBIDDEN', 'You made or edited this video, so someone else must approve it', 403);
            }
            if (watched !== true) throw conflict('Watch the whole video before approving it');
            const channel = locked.company_channel_id ? await db.MediaCompanyChannel.findByPk(locked.company_channel_id, { transaction: t }) : null;
            const missing = missingForApproval(locked, channel);
            if (missing.length) throw conflict(`Before approval: ${missing.join('; ')}`);
        } else if (RELEASED.includes(locked.status)) {
            throw conflict('Move this back to Review before withdrawing approval');
        }
        await locked.update({ approved_at: approved ? new Date() : null, approved_by_staff_id: approved ? approver?.id ?? null : null }, { transaction: t });
        await audit.record(req, { action: approved ? 'production.approved' : 'production.approval_withdrawn', targetType: 'production', targetId: locked.id, after: { title: locked.title } }, t);
        return locked;
    });
    return sendSuccess(req, res, row);
});

const channelFields = {
    name: z.string().trim().min(2).max(100),
    url: link,
    language: blank(z.string().trim().min(2).max(10)),
    made_for_kids: yesNo,
    owner_staff_id: reference,
    backup_staff_id: reference,
};
const channelCreateSchema = z.object(channelFields);
const channelUpdateSchema = z.object({ ...channelFields, active: z.boolean() }).partial()
    .refine((d) => Object.values(d).some((v) => v !== undefined), 'Nothing to change');

// Only people being newly assigned are checked.
const checkPeople = async (data, row = {}) => {
    for (const key of ['owner_staff_id', 'backup_staff_id']) {
        if (data[key] && data[key] !== row[key]) await checkReferences({ owner_staff_id: data[key] });
    }
};
const duplicateName = (err) => {
    throw err.name === 'SequelizeUniqueConstraintError' ? conflict('A channel with this name already exists') : err;
};

exports.channels = handler(async (req, res) => {
    const rows = await db.MediaCompanyChannel.findAll({ order: [['active', 'DESC'], ['name', 'ASC']] });
    const staff = await db.StaffMember.findAll({ where: { id: rows.flatMap((r) => [r.owner_staff_id, r.backup_staff_id]).filter(Boolean) } });
    const names = new Map(staff.map((s) => [s.id, s.display_name]));
    return sendSuccess(req, res, rows.map((r) => ({ ...r.toJSON(), owner_name: names.get(r.owner_staff_id) || null, backup_name: names.get(r.backup_staff_id) || null })));
});

exports.addChannel = handler(async (req, res) => {
    const data = defined(parse(channelCreateSchema, req.body));
    await checkPeople(data);
    const row = await db.sequelize.transaction(async (t) => {
        const created = await db.MediaCompanyChannel.create(data, { transaction: t });
        await audit.record(req, { action: 'company_channel.created', targetType: 'company_channel', targetId: created.id, after: { name: created.name } }, t);
        return created;
    }).catch(duplicateName);
    return sendSuccess(req, res, row, 201);
});

exports.updateChannel = handler(async (req, res) => {
    const changes = defined(parse(channelUpdateSchema, req.body));
    const row = await db.MediaCompanyChannel.findByPk(idOf(req));
    if (!row) throw notFound('Channel');
    await checkPeople(changes, row);
    const audienceChanged = changes.made_for_kids !== undefined && changes.made_for_kids !== row.made_for_kids;
    await db.sequelize.transaction(async (t) => {
        const before = Object.fromEntries(Object.keys(changes).map((k) => [k, row[k]]));
        await row.update(changes, { transaction: t });
        // The audience setting is part of what was approved.
        if (audienceChanged) {
            await db.MediaProduction.update({ approved_at: null, approved_by_staff_id: null },
                { where: { company_channel_id: row.id, status: { [Op.notIn]: [...RELEASED, 'cancelled'] } }, transaction: t });
        }
        await audit.record(req, { action: 'company_channel.updated', targetType: 'company_channel', targetId: row.id, before, after: changes }, t);
    }).catch(duplicateName);
    return sendSuccess(req, res, row);
});

const bulkSchema = z.object({
    ids: z.array(z.coerce.number().int().positive()).min(1).max(100),
    owner_staff_id: reference,
    priority: z.enum(['low', 'normal', 'high']).optional(),
    due_date: date,
});

// Only planning fields change in bulk; stages and anything an approver reviews are changed one at a time.
exports.bulk = handler(async (req, res) => {
    const { ids, ...rest } = parse(bulkSchema, req.body);
    const changes = defined(rest);
    if (!Object.keys(changes).length) throw conflict('Choose what to change');
    await checkReferences(changes);
    const rows = await db.sequelize.transaction(async (t) => {
        const found = await db.MediaProduction.findAll({ where: { id: ids, status: { [Op.notIn]: FINISHED } }, transaction: t, lock: t.LOCK.UPDATE });
        for (const row of found) {
            const before = Object.fromEntries(Object.keys(changes).map((k) => [k, row[k]]));
            const writes = { ...changes };
            if (changes.owner_staff_id !== undefined) writes.authors = await involved(row.authors, [row.owner_staff_id, changes.owner_staff_id]);
            await row.update(writes, { transaction: t });
            await audit.record(req, { action: 'production.updated', targetType: 'production', targetId: row.id, before, after: changes, note: 'bulk' }, t);
        }
        return found;
    });
    return sendSuccess(req, res, { changed: rows.length, skipped: ids.length - rows.length });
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
