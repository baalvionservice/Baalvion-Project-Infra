'use strict';
const { z } = require('zod');
const db = require('../models');
const { notify } = require('../service/notify');
const { brandFor } = require('../service/brandAccess');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const submitSchema = z.object({
    link: z.string().trim().url().max(500).regex(/^https:\/\//i, 'Use an https link'),
    notes: z.string().trim().max(1000).optional(),
    disclosure_confirmed: z.literal(true),
});
const reviewSchema = z.object({
    status: z.enum(['approved', 'changes_requested']),
    feedback: z.string().trim().max(1000).optional(),
}).refine((d) => d.status === 'approved' || d.feedback, { path: ['feedback'], message: 'Say what should change' });

const versions = (inviteId) => db.MediaDeliverable.findAll({ where: { invite_id: inviteId }, order: [['id', 'ASC']] });

// An invitation reached through the signed-in creator.
const creatorInvite = async (req) => {
    const creator = await db.MediaCreator.findOne({ where: { user_id: String(req.auth.userId) } });
    const invite = creator && (await db.MediaInvite.findOne({ where: { id: idOf(req), creator_id: creator.id } }));
    if (!invite) throw notFound('Invitation');
    return { creator, invite };
};

// An invitation reached through a brief the signed-in brand owns.
const brandInvite = async (req, inviteId) => {
    const access = await brandFor(req);
    if (access && access.role === 'viewer' && req.method !== 'GET') throw new AppError('FORBIDDEN', 'Your team role can view but not change this', 403);
    const brand = access && access.brand;
    const invite = brand && (await db.MediaInvite.findByPk(inviteId));
    const brief = invite && (await db.MediaBrief.findOne({ where: { id: invite.brief_id, brand_id: brand.id } }));
    if (!brief) throw notFound('Deliverable');
    return { brand, brief, invite };
};

exports.listForCreator = handler(async (req, res) => {
    const { invite } = await creatorInvite(req);
    return sendSuccess(req, res, await versions(invite.id));
});

exports.submit = handler(async (req, res) => {
    const { creator, invite } = await creatorInvite(req);
    const parsed = submitSchema.safeParse(req.body);
    if (!parsed.success) throw invalid(parsed);
    const brief = await db.MediaBrief.findByPk(invite.brief_id);
    if (invite.status !== 'accepted' || brief.status !== 'approved') throw new AppError('CONFLICT', 'This campaign is not open for deliverables', 409);
    const last = (await versions(invite.id)).at(-1);
    if (last && last.status !== 'changes_requested') {
        throw new AppError('CONFLICT', last.status === 'approved' ? 'This work is already approved' : 'Your last submission is still being reviewed', 409);
    }
    const { link, notes } = parsed.data;
    const row = await db.MediaDeliverable.create({ invite_id: invite.id, link, notes: notes || null });
    const brand = await db.MediaBrand.findByPk(brief.brand_id);
    await notify(brand.email, `Work submitted: ${brief.title}`, `${creator.display_name} sent work for review.`);
    return sendSuccess(req, res, row, 201);
});

exports.listForBrand = handler(async (req, res) => {
    const { invite } = await brandInvite(req, idOf(req));
    return sendSuccess(req, res, await versions(invite.id));
});

exports.review = handler(async (req, res) => {
    const row = await db.MediaDeliverable.findByPk(idOf(req));
    if (!row) throw notFound('Deliverable');
    const { brief, invite } = await brandInvite(req, row.invite_id);
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) throw invalid(parsed);
    if (row.status !== 'submitted') throw new AppError('CONFLICT', 'This submission has already been reviewed', 409);
    await row.update({ status: parsed.data.status, feedback: parsed.data.feedback || null, reviewed_at: new Date() });
    const creator = await db.MediaCreator.findByPk(invite.creator_id);
    await notify(creator.email, `${brief.title}: ${row.status.replace('_', ' ')}`, row.feedback || 'The brand approved your work.');
    return sendSuccess(req, res, row);
});
