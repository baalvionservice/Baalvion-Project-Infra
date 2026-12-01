'use strict';
const { z } = require('zod');
const db = require('../models');
const { notify } = require('../service/notify');
const { teamNotice } = require('../service/teamNotice');
const { findPage } = require('../utils/page');
const { Op } = require('sequelize');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const audit = require('../service/audit');
const { createFromEnquiry } = require('../service/creatorFromEnquiry');
const { readableTypes } = require('../service/staffPolicy');

const optionalText = (max) => z.string().trim().max(max).optional().transform((v) => v || null);

const submitSchema = z.object({
    type: z.enum(['membership', 'contact', 'service']),
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(255),
    channel_url: z.union([z.literal(''), z.string().trim().url().max(500).regex(/^https?:\/\//i)])
        .optional().transform((v) => v || null),
    audience_size: z.number().int().min(0).max(2_000_000_000).optional(),
    topic: optionalText(120),
    message: optionalText(2000),
    consent: z.literal(true),
}).refine((d) => d.type !== 'membership' || d.channel_url, {
    path: ['channel_url'],
    message: 'A channel link is required to apply',
});

exports.submit = async (req, res, next) => {
    try {
        const parsed = submitSchema.safeParse(req.body);
        if (!parsed.success) {
            return next(new AppError('VALIDATION_ERROR', 'Please check the form fields', 400, parsed.error.flatten().fieldErrors));
        }
        const { consent, ...data } = parsed.data;
        const row = await db.Enquiry.create(data);
        await teamNotice(data.type === 'membership' ? 'membership application' : 'message');
        return sendSuccess(req, res, { id: row.id }, 201);
    } catch (err) { return next(err); }
};

const reviewSchema = z.object({
    status: z.enum(['new', 'approved', 'rejected']),
    note: optionalText(500),
    // Email an approved applicant the way to create their account.
    invite: z.boolean().optional(),
});
const SITE = () => process.env.MEDIA_SITE_URL || 'https://media.baalvion.com';

exports.list = async (req, res, next) => {
    try {
        const types = readableTypes(req.staff.permissions);
        if (types.length === 0) return next(new AppError('FORBIDDEN', 'Your role has no access to applications', 403));
        // A requested type narrows the list but can never widen it beyond the caller's role.
        const wanted = String((req.query && req.query.type) || '');
        const type = wanted ? types.filter((t) => t === wanted) : types;
        const rows = await findPage(req, res, db.Enquiry, { where: { type }, search: ['name', 'email', 'topic', 'message', 'channel_url'], sortable: ['name', 'status', 'audience_size'] });
        return sendSuccess(req, res, rows);
    } catch (err) { return next(err); }
};

const bulkSchema = z.object({ ids: z.array(z.coerce.number().int().positive()).min(1).max(100), status: z.literal('rejected'), note: optionalText(500) });

// Many new applications can be turned down together. Approving creates records and sends email,
// so that stays one at a time. Anything already decided, or outside the role, is skipped.
exports.bulk = async (req, res, next) => {
    try {
        const parsed = bulkSchema.safeParse(req.body);
        if (!parsed.success) return next(new AppError('VALIDATION_ERROR', 'Only rejecting is available in bulk', 400));
        const { ids, status, note } = parsed.data;
        const types = ['membership', 'service', 'contact'].filter((t) => req.staff.permissions.includes(`enquiry.${t}.decide`));
        if (!types.length) return next(new AppError('FORBIDDEN', 'Your role can view these but not decide them', 403));
        const rows = await db.Enquiry.findAll({ where: { id: ids, type: types, status: 'new' } });
        await db.sequelize.transaction(async (t) => {
            for (const row of rows) {
                await row.update({ status, reviewed_by: String(req.auth.userId), reviewed_at: new Date() }, { transaction: t });
                await audit.record(req, { action: 'enquiry.status', targetType: 'enquiry', targetId: row.id, before: { status: 'new' }, after: { status }, note: note || 'bulk' }, t);
            }
        });
        return sendSuccess(req, res, { changed: rows.length, skipped: ids.length - rows.length });
    } catch (err) { return next(err); }
};

exports.review = async (req, res, next) => {
    try {
        const parsed = reviewSchema.safeParse(req.body);
        if (!parsed.success) return next(new AppError('VALIDATION_ERROR', 'Invalid decision', 400));
        const row = await db.Enquiry.findByPk(Number(req.params.id) || 0);
        // Rows outside the caller's role look the same as rows that do not exist.
        if (!row || !req.staff.permissions.includes(`enquiry.${row.type}.read`)) {
            return next(new AppError('NOT_FOUND', 'Enquiry not found', 404));
        }
        if (!req.staff.permissions.includes(`enquiry.${row.type}.decide`)) {
            return next(new AppError('FORBIDDEN', 'Your role can view this but not decide it', 403));
        }
        const { status, note, invite } = parsed.data;
        const newlyApproved = status === 'approved' && row.status !== 'approved';
        let creatorAdded = false;
        await db.sequelize.transaction(async (t) => {
            const before = { status: row.status };
            await row.update({ status, reviewed_by: String(req.auth.userId), reviewed_at: new Date() }, { transaction: t });
            await audit.record(req, { action: 'enquiry.status', targetType: 'enquiry', targetId: row.id, before, after: { status }, note }, t);
            // An approved applicant becomes a creator record, unless one already exists for them.
            if (newlyApproved && row.type === 'membership' && req.staff.permissions.includes('creator.manage')) {
                const existing = await db.MediaCreator.findOne({
                    where: { [Op.or]: [{ enquiry_id: row.id }, db.sequelize.where(db.sequelize.fn('lower', db.sequelize.col('email')), row.email.toLowerCase())] },
                    transaction: t,
                });
                if (!existing) {
                    await createFromEnquiry(req, row, t);
                    creatorAdded = true;
                }
            }
        });
        const invited = Boolean(invite) && newlyApproved && row.type === 'membership';
        if (invited) {
            await notify(row.email, 'Your Baalvion Media application is approved',
                `Hello ${row.name},\n\nYour application is approved. Create your account with this email address at ${SITE()}/auth/signup/creator, confirm your email, then complete your profile and add your channel in the studio.\n\nBaalvion Media will never ask for your password.`);
        }
        return sendSuccess(req, res, { ...row.toJSON(), invited, creator_added: creatorAdded });
    } catch (err) { return next(err); }
};
