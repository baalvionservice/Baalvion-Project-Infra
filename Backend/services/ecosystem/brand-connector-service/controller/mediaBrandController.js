'use strict';
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const { teamNotice } = require('../service/teamNotice');
const { accountEmail } = require('../service/accountEmail');
const { findPage } = require('../utils/page');
const audit = require('../service/audit');
const { publicCreator } = require('../service/creatorKit');
const { PLATFORMS } = require('../service/socialProfiles');
const { notify } = require('../service/notify');
const { brandFor, requireVerified } = require('../service/brandAccess');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { CURRENCIES } = require('../service/currencies');
const { fitsCurrency } = require('../service/money');

const text = (min, max) => z.string().trim().min(min).max(max);
const money = z.coerce.number().positive().max(999_999_999).multipleOf(0.01);

const brandSchema = z.object({
    company_name: text(2, 160),
    website: z.string().trim().url().max(500).regex(/^https?:\/\//i),
    contact_name: text(2, 120),
    email: z.string().trim().email().max(255),
    country: z.union([z.literal(''), z.string().trim().length(2).toUpperCase()]).transform((v) => v || null).nullish(),
});
const briefSchema = z.object({
    title: text(5, 160),
    goals: text(10, 2000),
    deliverables: text(10, 2000),
    usage_rights: text(5, 1000),
    cancellation_terms: text(5, 1000),
    budget: money,
    currency: z.enum(CURRENCIES),
    deadline: z.string().date().refine((d) => d >= new Date().toISOString().slice(0, 10), 'The deadline is in the past'),
}).refine((b) => fitsCurrency(b.budget, b.currency), { path: ['budget'], message: 'Too many decimals for this currency' });
const inviteSchema = z.object({ creator_id: z.coerce.number().int().positive(), fee: money });
const brandReview = z.object({ status: z.enum(['pending', 'verified', 'rejected']), note: z.string().trim().max(500).optional() });
const briefReview = z.object({ status: z.enum(['approved', 'rejected', 'closed']), note: z.string().trim().max(500).optional() });

const BRIEF_MOVES = { submitted: ['approved', 'rejected'], approved: ['closed'], rejected: [], closed: [] };

const invalid = (parsed) => new AppError('VALIDATION_ERROR', 'Please check the fields', 400, parsed.error.flatten().fieldErrors);
const notFound = (what) => new AppError('NOT_FOUND', `${what} not found`, 404);
const handler = (fn) => async (req, res, next) => {
    try {
        if (req.method !== 'GET' && req.auth.isImpersonation) throw new AppError('FORBIDDEN', 'Changes are not allowed while impersonating', 403);
        return await fn(req, res);
    } catch (err) { return next(err); }
};

// The brand is always the one owned by the signed-in account, never one named in the request.
const myBrand = async (req) => (await brandFor(req))?.brand || null;
const verifiedBrand = (req) => requireVerified(req);
const myBrief = async (req, brand) => {
    const brief = await db.MediaBrief.findOne({ where: { id: Number(req.params.id) || 0, brand_id: brand.id } });
    if (!brief) throw notFound('Brief');
    return brief;
};
const LISTED = { status: 'active', listed_consent: true };

// ── Brand side ──
exports.getMine = handler(async (req, res) => {
    const access = await brandFor(req);
    return sendSuccess(req, res, { brand: access ? access.brand : null, team_role: access ? access.role : null });
});

exports.saveMine = handler(async (req, res) => {
    const parsed = brandSchema.safeParse(req.body);
    if (!parsed.success) throw invalid(parsed);
    parsed.data.email = await accountEmail(req, parsed.data.email);
    const access = await brandFor(req);
    // Company details are the owner's to change.
    if (access && access.role !== 'owner') throw new AppError('FORBIDDEN', 'Only the company owner can change these details', 403);
    let brand = access ? access.brand : null;
    if (!brand) {
        const created = await db.MediaBrand.create({ ...parsed.data, user_id: String(req.auth.userId) });
        await teamNotice('brand waiting for verification');
        return sendSuccess(req, res, created, 201);
    }
    // A different name or website is a different claim, so it is checked again.
    const reverify = ['company_name', 'website'].some((k) => parsed.data[k] !== brand[k]);
    await brand.update({ ...parsed.data, ...(reverify ? { status: 'pending' } : {}) });
    return sendSuccess(req, res, brand);
});

exports.discover = handler(async (req, res) => {
    await verifiedBrand(req);
    const where = { ...LISTED };
    if (req.query.niche) where.niche = String(req.query.niche).replace(/\0/g, '');
    const country = String(req.query.country || '').toUpperCase();
    if (/^[A-Z]{2}$/.test(country)) where.country = country;
    const least = Math.floor(Number(req.query.min_followers));
    if (least > 0 && Number.isSafeInteger(least)) where.total_followers = { [Op.gte]: least };
    const platform = String(req.query.platform || '');
    if (Object.hasOwn(PLATFORMS, platform)) where.platforms = { [Op.contains]: [{ platform }] };
    const order = req.query.sort === 'followers' ? [['total_followers', 'DESC'], ['id', 'ASC']] : [['display_name', 'ASC'], ['id', 'ASC']];
    const rows = await findPage(req, res, db.MediaCreator, { where, search: ['display_name', 'niche', 'bio'], statuses: false, order });
    return sendSuccess(req, res, rows.map(publicCreator));
});

exports.myBriefs = handler(async (req, res) => {
    const brand = await myBrand(req);
    if (!brand) return sendSuccess(req, res, []);
    const briefs = await db.MediaBrief.findAll({ where: { brand_id: brand.id }, order: [['created_at', 'DESC']] });
    const invites = await db.MediaInvite.findAll({ where: { brief_id: briefs.map((b) => b.id) } });
    const creators = await db.MediaCreator.findAll({ where: { id: invites.map((i) => i.creator_id) } });
    const name = new Map(creators.map((c) => [c.id, c.display_name]));
    return sendSuccess(req, res, briefs.map((b) => ({
        ...b.toJSON(),
        invites: invites.filter((i) => i.brief_id === b.id).map((i) => ({ id: i.id, creator_id: i.creator_id, creator_name: name.get(i.creator_id), fee: i.fee, status: i.status })),
    })));
});

exports.createBrief = handler(async (req, res) => {
    const brand = await requireVerified(req, { write: true });
    const parsed = briefSchema.safeParse(req.body);
    if (!parsed.success) throw invalid(parsed);
    return sendSuccess(req, res, await db.MediaBrief.create({ ...parsed.data, brand_id: brand.id }), 201);
});

exports.invite = handler(async (req, res) => {
    const brand = await requireVerified(req, { write: true });
    const brief = await myBrief(req, brand);
    if (brief.status !== 'approved') throw new AppError('CONFLICT', 'The brief has not been approved', 409);
    const parsed = inviteSchema.safeParse(req.body);
    if (!parsed.success) throw invalid(parsed);
    if (!fitsCurrency(parsed.data.fee, brief.currency)) throw new AppError('VALIDATION_ERROR', `Too many decimals for ${brief.currency}`, 400);
    const creator = await db.MediaCreator.findOne({ where: { id: parsed.data.creator_id, ...LISTED } });
    if (!creator) throw notFound('Creator');
    if (await db.MediaInvite.findOne({ where: { brief_id: brief.id, creator_id: creator.id } })) {
        throw new AppError('CONFLICT', 'This creator has already been invited', 409);
    }
    const invite = await db.MediaInvite.create({ brief_id: brief.id, creator_id: creator.id, fee: parsed.data.fee });
    await notify(creator.email, `Invitation: ${brief.title}`, `${brand.company_name} invited you. Sign in to read the brief.`);
    return sendSuccess(req, res, invite, 201);
});

// ── Creator side ──
const myCreator = (req) => db.MediaCreator.findOne({ where: { user_id: String(req.auth.userId) } });

exports.myInvites = handler(async (req, res) => {
    const creator = await myCreator(req);
    if (!creator) return sendSuccess(req, res, []);
    const invites = await db.MediaInvite.findAll({ where: { creator_id: creator.id }, order: [['created_at', 'DESC']] });
    const briefs = await db.MediaBrief.findAll({ where: { id: invites.map((i) => i.brief_id) } });
    const brands = await db.MediaBrand.findAll({ where: { id: briefs.map((b) => b.brand_id) } });
    return sendSuccess(req, res, invites.map((invite) => {
        const brief = briefs.find((b) => b.id === invite.brief_id);
        const brand = brands.find((b) => b.id === brief.brand_id);
        const { title, goals, deliverables, usage_rights, cancellation_terms, currency, deadline, status } = brief;
        return {
            id: invite.id, fee: invite.fee, status: invite.status,
            brand: { company_name: brand.company_name, website: brand.website },
            brief: { title, goals, deliverables, usage_rights, cancellation_terms, currency, deadline, open: status === 'approved' },
        };
    }));
});

exports.respond = handler(async (req, res) => {
    const answer = z.enum(['accepted', 'declined']).safeParse(req.body && req.body.status);
    if (!answer.success) throw new AppError('VALIDATION_ERROR', 'Choose accept or decline', 400);
    const creator = await myCreator(req);
    const invite = creator && (await db.MediaInvite.findOne({ where: { id: Number(req.params.id) || 0, creator_id: creator.id } }));
    if (!invite) throw notFound('Invitation');
    const brief = await db.MediaBrief.findByPk(invite.brief_id);
    if (invite.status !== 'invited' || brief.status !== 'approved') throw new AppError('CONFLICT', 'This invitation can no longer be answered', 409);
    await invite.update({ status: answer.data, responded_at: new Date() });
    return sendSuccess(req, res, { id: invite.id, status: invite.status });
});

// ── Staff side ──
exports.listBrands = handler(async (req, res) =>
    sendSuccess(req, res, await findPage(req, res, db.MediaBrand, { search: ['company_name', 'email', 'website', 'contact_name'] })));

exports.listBriefs = handler(async (req, res) => {
    const briefs = await findPage(req, res, db.MediaBrief, { search: ['title', 'goals'] });
    const brands = await db.MediaBrand.findAll({ where: { id: briefs.map((b) => b.brand_id) } });
    const name = new Map(brands.map((b) => [b.id, b.company_name]));
    const invites = await db.MediaInvite.findAll({ where: { brief_id: briefs.map((b) => b.id) } });
    return sendSuccess(req, res, briefs.map((b) => ({
        ...b.toJSON(),
        company_name: name.get(b.brand_id),
        invites: invites.filter((i) => i.brief_id === b.id).map((i) => ({ id: i.id, creator_id: i.creator_id, status: i.status })),
    })));
});

const decide = (req, row, action, targetType, changes, note) =>
    db.sequelize.transaction(async (t) => {
        const before = { status: row.status };
        await row.update(changes, { transaction: t });
        await audit.record(req, { action, targetType, targetId: row.id, before, after: { status: changes.status }, note }, t);
    });

exports.reviewBrand = handler(async (req, res) => {
    const parsed = brandReview.safeParse(req.body);
    if (!parsed.success) throw invalid(parsed);
    const brand = await db.MediaBrand.findByPk(Number(req.params.id) || 0);
    if (!brand) throw notFound('Brand');
    await decide(req, brand, 'brand.status', 'brand', { status: parsed.data.status }, parsed.data.note);
    await notify(brand.email, `Company check: ${brand.status}`, 'Sign in to your brand dashboard for details.');
    return sendSuccess(req, res, brand);
});

exports.bulkReviewBrands = handler(async (req, res) => {
    const parsed = z.object({ ids: z.array(z.coerce.number().int().positive()).min(1).max(100), status: z.enum(['verified', 'rejected']) }).safeParse(req.body);
    if (!parsed.success) throw invalid(parsed);
    const { ids, status } = parsed.data;
    // Only brands still waiting are decided in bulk; earlier decisions are never overwritten.
    const waiting = await db.MediaBrand.findAll({ where: { id: ids, status: 'pending' } });
    for (const brand of waiting) {
        await decide(req, brand, 'brand.status', 'brand', { status }, 'bulk');
        await notify(brand.email, `Company check: ${status}`, 'Sign in to your brand dashboard for details.');
    }
    return sendSuccess(req, res, { changed: waiting.length, skipped: ids.length - waiting.length });
});

exports.reviewBrief = handler(async (req, res) => {
    const parsed = briefReview.safeParse(req.body);
    if (!parsed.success) throw invalid(parsed);
    const brief = await db.MediaBrief.findByPk(Number(req.params.id) || 0);
    if (!brief) throw notFound('Brief');
    const { status, note } = parsed.data;
    if (!BRIEF_MOVES[brief.status].includes(status)) throw new AppError('CONFLICT', `A ${brief.status} brief cannot be ${status}`, 409);
    await decide(req, brief, 'brief.status', 'brief', { status, review_note: note || null }, note);
    const owner = await db.MediaBrand.findByPk(brief.brand_id);
    if (owner) await notify(owner.email, `${brief.title}: ${status}`, 'Sign in to your brand dashboard for details.');
    return sendSuccess(req, res, brief);
});
