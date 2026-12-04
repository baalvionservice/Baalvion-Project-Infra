'use strict';
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const { teamNotice } = require('../service/teamNotice');
const { accountOf } = require('../service/accountEmail');
const { createFromEnquiry } = require('../service/creatorFromEnquiry');
const { findPage } = require('../utils/page');
const audit = require('../service/audit');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const definedOnly = require('../utils/defined');
const { TRANSITIONS, nextStatuses } = require('../service/creatorLifecycle');
const { isCountry, isTimeZone, canonicalLanguage } = require('../service/regions');
const { teamCondition } = require('../service/regionTeams');
// Payouts can be in any of the 54 supported currencies; the media kit's rates use its own shorter list.
const { CURRENCIES } = require('./mediaFinanceController');
const { kitSchema, withEngagement, CURRENCIES: KIT_CURRENCIES } = require('../service/creatorKit');
const { PLATFORMS, listedTwice } = require('../service/socialProfiles');

const empty = (v) => (v === '' ? null : v);
const blankOr = (schema) => z.union([z.literal(''), schema]).transform(empty).nullish();
const profileSchema = z.object({
    display_name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(255),
    channel_url: z.string().trim().url().max(500).regex(/^https?:\/\//i),
    niche: z.string().trim().max(60).transform(empty).nullish(),
    country: blankOr(z.string().trim().toUpperCase().refine(isCountry, 'Choose a country from the list')),
    timezone: blankOr(z.string().trim().max(64).refine(isTimeZone, 'Choose a time zone from the list')),
    language: blankOr(z.string().trim().max(35).transform((v, ctx) => canonicalLanguage(v) ?? (ctx.addIssue({ code: 'custom', message: 'Choose a language from the list' }), z.NEVER))),
    payout_currency: blankOr(z.string().trim().toUpperCase().refine((v) => CURRENCIES.includes(v), 'Choose a supported currency')),
    bio: z.string().trim().max(1000).transform(empty).nullish(),
    listed_consent: z.boolean().optional(),
    announcement_emails: z.boolean().optional(),
});
// Filters staff can combine on the creator list. manager=me shows the signed-in staff member's own creators.
const listFilters = z.object({
    country: z.string().trim().toUpperCase().refine(isCountry).optional().catch(undefined),
    niche: z.string().trim().min(1).max(60).optional().catch(undefined),
    relationship: z.enum(['independent', 'managed']).optional().catch(undefined),
    manager: z.string().trim().min(1).max(64).optional().catch(undefined),
    team: z.union([z.enum(['mine', 'none']), z.string().regex(/^[0-9]{1,9}$/)]).optional().catch(undefined),
});
const SUMMARY_BY = { country: 'country', status: 'status', niche: 'niche', relationship: 'relationship' };
const staffSchema = z.object({
    status: z.enum(Object.keys(TRANSITIONS)).optional(),
    relationship: z.enum(['independent', 'managed']).optional(),
    manager_user_id: z.string().trim().max(64).transform(empty).nullish(),
    user_id: z.string().trim().max(64).transform(empty).nullish(),
    note: z.string().trim().max(500).optional(),
});

const invalid = (parsed) => new AppError('VALIDATION_ERROR', 'Please check the fields', 400, parsed.error.flatten().fieldErrors);
const withNext = (row) => { const r = row.toJSON(); return { ...r, platforms: withEngagement(r.platforms), total_followers: Number(r.total_followers || 0), next_statuses: nextStatuses(row.status) }; };
// What a creator may see about their own record: no internal manager account.
const own = (row) => {
    const { manager_user_id, enquiry_id, kit_checked_by, ...rest } = row.toJSON();
    return { ...rest, platforms: withEngagement(rest.platforms), total_followers: Number(rest.total_followers || 0), has_manager: Boolean(manager_user_id) };
};
const mine = (req) => db.MediaCreator.findOne({ where: { user_id: String(req.auth.userId) } });

// An approved application already has a record without an account. The person who proves they own
// that email takes it over, so they are not listed twice. Unproved addresses never claim anything.
const claim = async (req, { email, verified }) => {
    if (!verified) return null;
    const rows = await db.MediaCreator.findAll({
        where: { user_id: null, [Op.and]: [db.sequelize.where(db.sequelize.fn('lower', db.sequelize.col('email')), email.toLowerCase())] },
        limit: 2,
    });
    // Two waiting records for one address need a person to decide which is right.
    return rows.length === 1 ? rows[0] : null;
};

// What an approved applicant already told us, so they are not asked twice. Only for a proved address,
// and only to fill in the form: nothing is claimed until they save.
const waitingFor = async (req) => {
    const waiting = await claim(req, await accountOf(req, '')).catch(() => null);
    return waiting ? { display_name: waiting.display_name, channel_url: waiting.channel_url } : null;
};

// ── Creator's own record: always found by the signed-in account, never by a supplied ID ──
exports.getMine = async (req, res, next) => {
    try {
        const row = await mine(req);
        return sendSuccess(req, res, { user_id: String(req.auth.userId), profile: row ? own(row) : null, application: row ? null : await waitingFor(req) });
    } catch (err) { return next(err); }
};

exports.saveMine = async (req, res, next) => {
    try {
        if (req.auth.isImpersonation) return next(new AppError('FORBIDDEN', 'Changes are not allowed while impersonating', 403));
        const parsed = profileSchema.safeParse(req.body);
        if (!parsed.success) return next(invalid(parsed));
        const account = await accountOf(req, parsed.data.email);
        // A field the form did not send is left as it is, so an older page cannot wipe newer settings.
        const fields = { ...definedOnly(parsed.data), email: account.email };
        let row = (await mine(req)) || (await claim(req, account));
        // A different channel is a different claim: an approved creator is checked again.
        const recheck = row && !['applied', 'screening', 'archived'].includes(row.status) && fields.channel_url !== row.channel_url;
        if (row) await row.update({ ...fields, user_id: String(req.auth.userId), ...(recheck ? { status: 'screening' } : {}) });
        else {
            row = await db.MediaCreator.create({ ...fields, user_id: String(req.auth.userId) });
            await teamNotice('creator waiting for approval');
        }
        return sendSuccess(req, res, own(row));
    } catch (err) { return next(err); }
};

// ── Media kit: the creator's own figures, which brands read before choosing ──
const kitView = (row) => ({
    kit: row ? { platforms: withEngagement(row.platforms), audience: row.audience, commercial: row.commercial, phone: row.phone, total_followers: Number(row.total_followers || 0), updated_at: row.kit_updated_at, checked_at: row.kit_checked_at } : null,
    options: { platforms: Object.keys(PLATFORMS), currencies: KIT_CURRENCIES },
});

// The database does not keep the order of keys, so both sides are put in one order before comparing.
const settled = (v) => (Array.isArray(v) ? v.map(settled) : v && typeof v === "object" ? Object.keys(v).sort().filter((k) => v[k] != null && k !== "checked_at").map((k) => [k, settled(v[k])]) : v);
/** What the team looked at, apart from things that change by themselves. */
const figures = (platforms, audience) => JSON.stringify(settled([platforms, audience ?? {}]));

exports.getKit = async (req, res, next) => {
    try { return sendSuccess(req, res, kitView(await mine(req))); } catch (err) { return next(err); }
};

exports.saveKit = async (req, res, next) => {
    try {
        if (req.auth.isImpersonation) return next(new AppError('FORBIDDEN', 'Changes are not allowed while impersonating', 403));
        if (req.auth.emailVerified !== true) return next(new AppError('EMAIL_NOT_VERIFIED', 'Please confirm your email address first', 403));
        const parsed = kitSchema.safeParse(req.body);
        if (!parsed.success) return next(invalid(parsed));
        const row = await mine(req);
        if (!row) return next(new AppError('CONFLICT', 'Save your profile first', 409));
        const { platforms, audience, commercial, phone } = parsed.data;
        if (listedTwice(platforms)) return next(new AppError('VALIDATION_ERROR', 'The same profile is listed twice.', 400));
        // Every figure is the creator's own until staff compare it with their screenshots. Nothing is read from a platform and stored.
        const checked = platforms.map((p) => ({ ...p, source: 'self_reported' }));
        const changed = figures(checked, audience) !== figures(row.platforms ?? [], row.audience);
        await row.update({
            platforms: checked, audience, commercial, ...(phone === undefined ? {} : { phone: phone || null }),
            total_followers: checked.reduce((n, p) => n + p.followers, 0), kit_updated_at: new Date(),
            // New figures have not been looked at by anyone.
            ...(changed ? { kit_checked_at: null, kit_checked_by: null } : {}),
        });
        return sendSuccess(req, res, kitView(row));
    } catch (err) { return next(err); }
};

// Staff say they compared the figures with the creator's screenshots. Brands see that, and when.
exports.checkKit = async (req, res, next) => {
    try {
        const parsed = z.object({ checked: z.boolean(), note: z.string().trim().max(500).optional() }).strict().safeParse(req.body);
        if (!parsed.success) return next(invalid(parsed));
        const row = await db.MediaCreator.findByPk(Number(req.params.id) || 0);
        if (!row) return next(new AppError('NOT_FOUND', 'Creator not found', 404));
        if (!row.kit_updated_at) return next(new AppError('CONFLICT', 'This creator has not filled in a media kit', 409));
        await db.sequelize.transaction(async (t) => {
            await row.update({ kit_checked_at: parsed.data.checked ? new Date() : null, kit_checked_by: parsed.data.checked ? String(req.auth.userId) : null }, { transaction: t });
            await audit.record(req, { action: 'creator.figures_checked', targetType: 'creator', targetId: row.id, after: { checked: parsed.data.checked }, note: parsed.data.note || null }, t);
        });
        return sendSuccess(req, res, withNext(row));
    } catch (err) { return next(err); }
};

// ── Staff ──
exports.list = async (req, res, next) => {
    try {
        const where = await creatorWhere(req);
        const rows = await findPage(req, res, db.MediaCreator, {
            where, search: ['display_name', 'email', 'channel_url', 'niche'], sortable: ['display_name', 'status', 'country', 'niche', 'total_followers', 'created_at'], countCap: 10_000,
        });
        return sendSuccess(req, res, rows.map(withNext));
    } catch (err) { return next(err); }
};

/** The list filters from the address: ?country=IN&niche=&relationship=&manager=me|none|<id>&team=mine|none|<id>. Bad values are ignored. */
async function creatorWhere(req) {
    const f = listFilters.parse(req.query || {});
    const where = {};
    if (f.country) where.country = f.country;
    if (f.niche) where.niche = f.niche;
    if (f.relationship) where.relationship = f.relationship;
    if (f.manager === 'me') where.manager_user_id = String(req.auth.userId);
    else if (f.manager === 'none') where.manager_user_id = null;
    else if (f.manager) where.manager_user_id = f.manager;
    // A team filter adds to any country filter; both must hold.
    const team = await teamCondition(f.team, req.auth.userId);
    if (team) where[Op.and] = [team];
    return where;
}

// How many creators per country (or status, niche, relationship), for the staff overview and to
// split work between regional teams. Counted by the database, never by loading the rows.
exports.summary = async (req, res, next) => {
    try {
        const column = SUMMARY_BY[String((req.query || {}).by || 'country')];
        if (!column) return next(new AppError('VALIDATION_ERROR', 'by must be country, status, niche or relationship', 400));
        const { status } = req.query || {};
        const where = { ...(await creatorWhere(req)), ...(status ? { status: String(status).slice(0, 20) } : {}) };
        const rows = await db.MediaCreator.findAll({
            where,
            attributes: [[db.sequelize.col(column), 'key'], [db.sequelize.fn('count', db.sequelize.col('id')), 'count']],
            group: [column],
            order: [[db.sequelize.literal('count'), 'DESC']],
            limit: 300,
            raw: true,
        });
        return sendSuccess(req, res, rows.map((r) => ({ key: r.key, count: Number(r.count) })));
    } catch (err) { return next(err); }
};

exports.createFromEnquiry = async (req, res, next) => {
    try {
        const enquiry = await db.Enquiry.findByPk(Number(req.params.enquiryId) || 0);
        if (!enquiry || enquiry.type !== 'membership') return next(new AppError('NOT_FOUND', 'Application not found', 404));
        if (enquiry.status !== 'approved') return next(new AppError('CONFLICT', 'Approve the application first', 409));
        if (await db.MediaCreator.findOne({ where: { enquiry_id: enquiry.id } })) {
            return next(new AppError('CONFLICT', 'A creator record already exists for this application', 409));
        }
        const row = await db.sequelize.transaction((t) => createFromEnquiry(req, enquiry, t));
        return sendSuccess(req, res, withNext(row), 201);
    } catch (err) { return next(err); }
};

const BULK = z.object({ ids: z.array(z.coerce.number().int().positive()).min(1).max(100), status: z.enum(['screening', 'approved', 'onboarding', 'active', 'archived']) });

// Moves many creators one step. Anyone for whom that step is not allowed is skipped, not forced.
exports.bulk = async (req, res, next) => {
    try {
        const parsed = BULK.safeParse(req.body);
        if (!parsed.success) return next(invalid(parsed));
        const { ids, status } = parsed.data;
        const rows = await db.MediaCreator.findAll({ where: { id: ids } });
        const allowed = rows.filter((row) => nextStatuses(row.status).includes(status));
        await db.sequelize.transaction(async (t) => {
            for (const row of allowed) {
                const before = { status: row.status };
                await row.update({ status }, { transaction: t });
                await audit.record(req, { action: 'creator.changed', targetType: 'creator', targetId: row.id, before, after: { status }, note: 'bulk' }, t);
            }
        });
        return sendSuccess(req, res, { changed: allowed.length, skipped: ids.length - allowed.length });
    } catch (err) { return next(err); }
};

exports.update = async (req, res, next) => {
    try {
        const parsed = staffSchema.safeParse(req.body);
        if (!parsed.success) return next(invalid(parsed));
        const row = await db.MediaCreator.findByPk(Number(req.params.id) || 0);
        if (!row) return next(new AppError('NOT_FOUND', 'Creator not found', 404));
        const { note, ...sent } = parsed.data;
        const changes = definedOnly(sent);
        if (changes.status && !nextStatuses(row.status).includes(changes.status)) {
            return next(new AppError('CONFLICT', `A ${row.status} creator cannot move to ${changes.status}`, 409));
        }
        if (changes.user_id && changes.user_id !== row.user_id && (await db.MediaCreator.findOne({ where: { user_id: changes.user_id } }))) {
            return next(new AppError('CONFLICT', 'That account is already linked to another creator', 409));
        }
        if (Object.keys(changes).length === 0 && !note) return next(new AppError('VALIDATION_ERROR', 'Nothing to change', 400));
        await db.sequelize.transaction(async (t) => {
            const before = Object.fromEntries(Object.keys(changes).map((k) => [k, row[k]]));
            await row.update(changes, { transaction: t });
            await audit.record(req, { action: 'creator.changed', targetType: 'creator', targetId: row.id, before, after: changes, note }, t);
        });
        return sendSuccess(req, res, withNext(row));
    } catch (err) { return next(err); }
};

exports.creatorWhere = creatorWhere;
