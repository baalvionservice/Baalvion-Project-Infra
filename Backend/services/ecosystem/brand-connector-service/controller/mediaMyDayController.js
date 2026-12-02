'use strict';
// One person's work and the things about to go wrong. Each part is included only if the role
// may already see those records on their own screen.
const { Op } = require('sequelize');
const db = require('../models');
const { sendSuccess } = require('../utils/response');
const { handler } = require('../utils/handler');

const SHOWN = 5;
const SOON_MS = 3 * 86_400_000;
const FINISHED = ['published', 'cancelled'];
const CASE_DONE = ['resolved', 'closed'];

// "Today" for date-only fields is the date where the team works.
const today = (now) => new Intl.DateTimeFormat('en-CA', { timeZone: process.env.MEDIA_TIMEZONE || 'Asia/Kolkata' }).format(now);

const production = (r) => ({ id: r.id, title: r.title, detail: r.status.replaceAll('_', ' '), due: r.due_date, publish_at: r.publish_at, q: r.title });

/** The first few of a set, soonest first, and how many there are. */
const some = async (model, where, order, item) => {
    const count = await db[model].count({ where });
    if (!count) return { count, items: [] };
    return { count, items: (await db[model].findAll({ where, order, limit: SHOWN })).map(item) };
};

const alertsFor = async (can, now) => {
    const soon = new Date(now.getTime() + SOON_MS);
    const found = [];
    const add = async (when, key, tone, text, view, model, where, order, item) => {
        if (!when) return;
        const result = await some(model, where, order, item);
        if (result.count) found.push({ key, tone, text, view, ...result });
    };
    const open = { status: { [Op.notIn]: FINISHED } };
    const reads = can('production.read');

    await add(reads, 'publish_unapproved', 'bad', 'Due to publish within 3 days without approval', 'production', 'MediaProduction',
        { ...open, company_channel_id: { [Op.ne]: null }, approved_at: null, publish_at: { [Op.lte]: soon } }, [['publish_at', 'ASC']], production);
    // In Review and approved (or not a company video): nothing but a publish date is missing.
    await add(reads, 'ready_to_schedule', 'warn', 'Videos ready to be scheduled', 'schedule', 'MediaProduction',
        { status: 'review', [Op.or]: [{ company_channel_id: null }, { approved_at: { [Op.ne]: null } }] }, [['due_date', 'ASC NULLS LAST'], ['id', 'ASC']], production);
    await add(reads, 'publish_passed', 'warn', 'Publish time has passed but not marked published', 'production', 'MediaProduction',
        { status: 'scheduled', publish_at: { [Op.lt]: now } }, [['publish_at', 'ASC']], production);
    await add(reads, 'production_late', 'warn', 'Productions past their deadline', 'production', 'MediaProduction',
        { ...open, due_date: { [Op.lt]: today(now) } }, [['due_date', 'ASC']], production);
    await add(can('ticket.read'), 'tickets_late', 'bad', 'Support tickets past their reply time', 'support', 'MediaTicket',
        { status: 'open', due_at: { [Op.lt]: now } }, [['due_at', 'ASC']], (r) => ({ id: r.id, title: r.subject, detail: r.email, due: r.due_at, q: r.subject }));
    await add(can('privacy.manage'), 'privacy_due', 'bad', 'Data deletion requests due within 3 days or overdue', 'privacy', 'MediaPrivacyRequest',
        { status: 'open', due_at: { [Op.lte]: soon } }, [['due_at', 'ASC']], (r) => ({ id: r.id, title: r.email, detail: 'Asked to be deleted', due: r.due_at, q: '' }));
    await add(can('rights.read'), 'cases_due', 'bad', 'Copyright cases due within 3 days or overdue', 'rights', 'MediaCase',
        { status: { [Op.notIn]: CASE_DONE }, deadline: { [Op.lte]: today(soon) } }, [['deadline', 'ASC']],
        (r) => ({ id: r.id, title: r.kind.replaceAll('_', ' '), detail: r.status.replaceAll('_', ' '), due: r.deadline, q: '' }));
    await add(can('production.approve'), 'channels_uncovered', 'warn', 'Our channels without an owner or a backup', 'ourchannels', 'MediaCompanyChannel',
        { active: true, [Op.or]: [{ owner_staff_id: null }, { backup_staff_id: null }] }, [['name', 'ASC']],
        (r) => ({ id: r.id, title: r.name, detail: r.owner_staff_id ? 'No backup' : 'No owner', q: '' }));
    // Reds first.
    return found.sort((a, b) => Number(a.tone !== 'bad') - Number(b.tone !== 'bad'));
};

exports.myDay = handler(async (req, res) => {
    const can = (permission) => req.staff.permissions.includes(permission);
    const now = new Date();
    const me = String(req.auth.userId);
    const staff = await db.StaffMember.findOne({ where: { user_id: me, active: true } });
    const mine = [];
    const add = (key, text, view, result) => { if (result.count) mine.push({ key, text, view, ...result }); };

    if (staff && can('production.read')) {
        add('my_productions', 'Productions you own', 'production', await some('MediaProduction',
            { owner_staff_id: staff.id, status: { [Op.notIn]: FINISHED } }, [['due_date', 'ASC NULLS LAST'], ['id', 'ASC']], production));
        const where = { assignee_staff_id: staff.id, done_at: null };
        const tasks = await db.MediaProductionTask.findAll({ where, order: [['due_date', 'ASC NULLS LAST'], ['id', 'ASC']], limit: 200 });
        const parents = new Map((await db.MediaProduction.findAll({ where: { id: tasks.map((t) => t.production_id), status: { [Op.notIn]: FINISHED } } })).map((p) => [p.id, p]));
        const live = tasks.filter((t) => parents.has(t.production_id));
        add('my_tasks', 'Tasks assigned to you', 'production', {
            count: live.length,
            items: live.slice(0, SHOWN).map((t) => ({ id: t.production_id, title: t.title, detail: parents.get(t.production_id).title, due: t.due_date, q: parents.get(t.production_id).title })),
        });
    }
    if (can('ticket.read')) {
        add('my_tickets', 'Support tickets assigned to you', 'support', await some('MediaTicket',
            { assignee_id: me, status: ['open', 'waiting'] }, [['due_at', 'ASC']], (r) => ({ id: r.id, title: r.subject, detail: r.status, due: r.due_at, q: r.subject })));
    }
    if (can('production.approve')) {
        // Only what this person is allowed to approve: nothing they made, edited or own.
        const waiting = await db.MediaProduction.findAll({
            where: { company_channel_id: { [Op.ne]: null }, approved_at: null, status: ['editing', 'review'], created_by: { [Op.ne]: me } },
            order: [['publish_at', 'ASC NULLS LAST'], ['id', 'ASC']], limit: 500,
        });
        const allowed = waiting.filter((r) => !r.authors.includes(me) && !(staff && r.owner_staff_id === staff.id));
        add('my_approvals', 'Waiting for your approval', 'production', { count: allowed.length, items: allowed.slice(0, SHOWN).map(production) });
    }

    return sendSuccess(req, res, { mine, alerts: await alertsFor(can, now) });
});
