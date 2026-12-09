'use strict';
// A person's rights over their own data, and their earnings statement.
const { z } = require('zod');
const db = require('../models');
const { teamNotice } = require('../service/teamNotice');
const { accountEmail } = require('../service/accountEmail');
const { findPage } = require('../utils/page');
const audit = require('../service/audit');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

// YouTube's developer policy allows 7 calendar days to act on a deletion request.
const DAYS = 7;
const plain = (rows) => rows.map((r) => (r.toJSON ? r.toJSON() : r));
const without = (rows, ...keys) => plain(rows).map((row) => Object.fromEntries(Object.entries(row).filter(([k]) => !keys.includes(k))));

// Everything is looked up from the signed-in account; no identifier comes from the request.
exports.exportMine = handler(async (req, res) => {
    const user = String(req.auth.userId);
    const creator = await db.MediaCreator.findOne({ where: { user_id: user } });
    const brand = await db.MediaBrand.findOne({ where: { user_id: user } });
    const mine = creator ? { creator_id: creator.id } : null;
    const rows = (model, where) => (where ? db[model].findAll({ where }) : []);
    const tickets = await rows('MediaTicket', { user_id: user });
    const invitations = await rows('MediaInvite', mine);
    return sendSuccess(req, res, {
        exported_at: new Date().toISOString(),
        creator: creator ? without([creator], 'manager_user_id')[0] : null,
        company: brand ? plain([brand])[0] : null,
        channels: plain(await rows('MediaChannel', mine)),
        invitations: plain(invitations),
        messages: without(await rows('MediaMessage', mine && { invite_id: invitations.map((i) => i.id) }), 'author_id'),
        lessons: plain(await rows('MediaLesson', mine)),
        referrals: plain(await rows('MediaReferral', mine && { referrer_creator_id: creator.id })),
        sent_messages: without(await rows('MediaMessage', { author_id: user }), 'author_id'),
        contracts: plain(await rows('MediaContract', mine && { ...mine, status: ['sent', 'accepted', 'declined', 'terminated'] })),
        rights_records: plain(await rows('MediaAsset', mine)),
        cases: without(await rows('MediaCase', mine), 'staff_note'),
        earnings: without(await rows('MediaEarning', mine), 'created_by'),
        briefs: plain(await rows('MediaBrief', brand && { brand_id: brand.id })),
        support: without(tickets, 'assignee_id'),
        support_messages: without(await rows('MediaTicketMessage', { ticket_id: tickets.map((t) => t.id), internal: false }), 'author_id'),
        documents: without(await rows('MediaDocument', { owner_user_id: user }), 'storage_name'),
    });
});

exports.myDeletion = handler(async (req, res) => {
    const row = await db.MediaPrivacyRequest.findOne({ where: { user_id: String(req.auth.userId) }, order: [['id', 'DESC']] });
    return sendSuccess(req, res, row && { status: row.status, due_at: row.due_at, outcome: row.outcome });
});

exports.requestDeletion = handler(async (req, res) => {
    const parsed = z.object({ email: z.string().trim().email().max(255) }).safeParse(req.body);
    if (!parsed.success) throw invalid(parsed);
    const user = String(req.auth.userId);
    if (await db.MediaPrivacyRequest.findOne({ where: { user_id: user, status: 'open' } })) {
        throw new AppError('CONFLICT', 'Your request is already open', 409);
    }
    const row = await db.MediaPrivacyRequest.create({ user_id: user, email: await accountEmail(req, parsed.data.email), due_at: new Date(Date.now() + DAYS * 86_400_000) });
    await teamNotice('data deletion request');
    return sendSuccess(req, res, { status: row.status, due_at: row.due_at }, 201);
});

exports.requests = handler(async (req, res) => {
    const rows = await findPage(req, res, db.MediaPrivacyRequest, { search: ['email'], order: [['due_at', 'ASC'], ['id', 'ASC']] });
    return sendSuccess(req, res, rows.map((r) => ({ ...r.toJSON(), overdue: r.status === 'open' && r.due_at < new Date() })));
});

// Closing records what was deleted and what had to be kept. Deletion itself is done by a person.
exports.closeRequest = handler(async (req, res) => {
    const parsed = z.object({ status: z.enum(['done', 'refused']), outcome: z.string().trim().min(10).max(1000) }).safeParse(req.body);
    if (!parsed.success) throw invalid(parsed);
    const row = await db.MediaPrivacyRequest.findByPk(idOf(req));
    if (!row) throw notFound('Request');
    if (row.status !== 'open') throw new AppError('CONFLICT', 'This request is already closed', 409);
    await db.sequelize.transaction(async (t) => {
        await row.update(parsed.data, { transaction: t });
        await audit.record(req, { action: 'privacy.closed', targetType: 'privacy', targetId: row.id, after: { status: row.status } }, t);
    });
    return sendSuccess(req, res, row);
});
