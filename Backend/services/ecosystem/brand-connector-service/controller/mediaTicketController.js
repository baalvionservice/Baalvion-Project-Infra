'use strict';
const { z } = require('zod');
const db = require('../models');
const { teamNotice } = require('../service/teamNotice');
const { accountEmail } = require('../service/accountEmail');
const { findPage } = require('../utils/page');
const audit = require('../service/audit');
const { notify } = require('../service/notify');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const CATEGORIES = ['account', 'channel', 'copyright', 'campaign', 'payment', 'privacy', 'other'];
// First-response targets in hours. Adjust once real staffing is known.
const TARGET_HOURS = { high: 24, normal: 72 };

const body = z.string().trim().min(2).max(4000);
const openSchema = z.object({ email: z.string().trim().email().max(255), subject: z.string().trim().min(5).max(160), category: z.enum(CATEGORIES), body });
const staffSchema = z.object({
    reply: body.optional(),
    internal: z.boolean().optional(),
    status: z.enum(['open', 'waiting', 'resolved']).optional(),
    assign_to_me: z.boolean().optional(),
});

const dueFor = (priority) => new Date(Date.now() + TARGET_HOURS[priority] * 3600_000);
const messages = (ticketId, includeInternal) => db.MediaTicketMessage.findAll({
    where: { ticket_id: ticketId, ...(includeInternal ? {} : { internal: false }) },
    order: [['id', 'ASC']],
});
// What the person who raised the ticket may see: no staff accounts, no internal notes.
const forRequester = async (t) => ({
    id: t.id, subject: t.subject, category: t.category, status: t.status,
    messages: (await messages(t.id, false)).map((m) => ({ id: m.id, from_staff: m.from_staff, body: m.body })),
});
const myTicket = async (req) => {
    const ticket = await db.MediaTicket.findOne({ where: { id: idOf(req), user_id: String(req.auth.userId) } });
    if (!ticket) throw notFound('Ticket');
    return ticket;
};

exports.mine = handler(async (req, res) => {
    const rows = await db.MediaTicket.findAll({ where: { user_id: String(req.auth.userId) }, order: [['created_at', 'DESC']], limit: 50 });
    return sendSuccess(req, res, await Promise.all(rows.map(forRequester)));
});

exports.open = handler(async (req, res) => {
    const parsed = openSchema.safeParse(req.body);
    if (!parsed.success) throw invalid(parsed);
    const userId = String(req.auth.userId);
    if ((await db.MediaTicket.count({ where: { user_id: userId, status: ['open', 'waiting'] } })) >= 10) {
        throw new AppError('CONFLICT', 'You have 10 open requests already. Please add to one of them.', 409);
    }
    const { subject, category } = parsed.data;
    const email = await accountEmail(req, parsed.data.email);
    const priority = ['privacy', 'payment', 'account'].includes(category) ? 'high' : 'normal';
    const ticket = await db.MediaTicket.create({ user_id: userId, email, subject, category, priority, due_at: dueFor(priority) });
    await db.MediaTicketMessage.create({ ticket_id: ticket.id, from_staff: false, author_id: userId, body: parsed.data.body });
    await teamNotice('support request');
    return sendSuccess(req, res, await forRequester(ticket), 201);
});

exports.reply = handler(async (req, res) => {
    const ticket = await myTicket(req);
    const parsed = body.safeParse(req.body && req.body.body);
    if (!parsed.success) throw new AppError('VALIDATION_ERROR', 'Write a message', 400);
    await db.MediaTicketMessage.create({ ticket_id: ticket.id, from_staff: false, author_id: String(req.auth.userId), body: parsed.data });
    await ticket.update({ status: 'open', due_at: dueFor(ticket.priority) });
    return sendSuccess(req, res, await forRequester(ticket));
});

exports.list = handler(async (req, res) => {
    const rows = await findPage(req, res, db.MediaTicket, { search: ['subject', 'email'], order: [['due_at', 'ASC'], ['id', 'ASC']] });
    return sendSuccess(req, res, rows.map((t) => ({ ...t.toJSON(), overdue: t.status === 'open' && t.due_at < new Date() })));
});

exports.thread = handler(async (req, res) => {
    const ticket = await db.MediaTicket.findByPk(idOf(req));
    if (!ticket) throw notFound('Ticket');
    return sendSuccess(req, res, await messages(ticket.id, true));
});

exports.update = handler(async (req, res) => {
    const parsed = staffSchema.safeParse(req.body);
    if (!parsed.success) throw invalid(parsed);
    const ticket = await db.MediaTicket.findByPk(idOf(req));
    if (!ticket) throw notFound('Ticket');
    const { reply, internal = false, status, assign_to_me: assign } = parsed.data;
    const changes = {};
    if (status) changes.status = status;
    else if (reply && !internal) changes.status = 'waiting';
    if (assign) changes.assignee_id = String(req.auth.userId);
    await db.sequelize.transaction(async (t) => {
        if (reply) {
            await db.MediaTicketMessage.create({ ticket_id: ticket.id, from_staff: true, author_id: String(req.auth.userId), internal, body: reply }, { transaction: t });
        }
        const before = { status: ticket.status, assignee_id: ticket.assignee_id };
        await ticket.update(changes, { transaction: t });
        await audit.record(req, { action: 'ticket.changed', targetType: 'ticket', targetId: ticket.id, before, after: { ...changes, replied: Boolean(reply), internal } }, t);
    });
    // The reply text stays on the site; email only says there is one.
    if (reply && !internal) await notify(ticket.email, `Reply to your request: ${ticket.subject}`, 'Sign in to read it.');
    return sendSuccess(req, res, ticket);
});

exports.outbox = handler(async (req, res) =>
    sendSuccess(req, res, await findPage(req, res, db.MediaOutbox, { search: ['to_email', 'subject'] })));
