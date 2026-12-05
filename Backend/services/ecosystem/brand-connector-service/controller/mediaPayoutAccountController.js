'use strict';
// Where each creator wants to be paid. The creator enters it; finance staff check it before money is sent.
// Staff see a masked summary. Seeing the full details needs finance.approve, and every look is audited.
const { z } = require('zod');
const db = require('../models');
const { findPage } = require('../utils/page');
const audit = require('../service/audit');
const vault = require('../service/payoutDetails');
const { notify } = require('../service/notify');
const { isCountry } = require('../service/regions');
const { CURRENCIES } = require('../service/currencies');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const off = () => new AppError('UNAVAILABLE', 'Payout details cannot be saved yet. The team has been told.', 503);
const fieldError = (fields) => new AppError('VALIDATION_ERROR', 'Please check the fields', 400, fields);

const accountSchema = z.object({
    method: z.enum(vault.METHODS),
    holder_name: z.string().trim().min(2).max(120),
    country: z.string().trim().toUpperCase().refine(isCountry, 'Choose a country from the list'),
    currency: z.enum(CURRENCIES),
    details: z.record(z.string(), z.unknown()),
    tax_id: z.string().optional(),
});

/** Never includes the sealed columns. */
const publicView = (row) => ({
    id: row.id, method: row.method, method_label: vault.METHOD_LABELS[row.method], holder_name: row.holder_name, country: row.country,
    currency: row.currency, summary: row.summary, tax_id_summary: row.tax_id_summary, status: row.status,
    check_note: row.check_note, checked_at: row.checked_at, updated_at: row.updatedAt,
});

const myCreator = async (req) => {
    const creator = await db.MediaCreator.findOne({ where: { user_id: String(req.auth.userId) } });
    if (!creator) throw notFound('Creator profile');
    return creator;
};
// Audit entries need a role; a creator acting on their own record is recorded as 'creator'.
const asCreator = (req) => ({ ...req, staff: { role: 'creator' } });

exports.mine = handler(async (req, res) => {
    const creator = await db.MediaCreator.findOne({ where: { user_id: String(req.auth.userId) } });
    const row = creator && await db.MediaPayoutAccount.findOne({ where: { creator_id: creator.id } });
    return sendSuccess(req, res, {
        can_save: vault.enabled(),
        methods: vault.METHODS.map((value) => ({ value, label: vault.METHOD_LABELS[value] })),
        currencies: CURRENCIES,
        account: row ? publicView(row) : null,
    });
});

exports.saveMine = handler(async (req, res) => {
    if (!vault.enabled()) throw off();
    const parsed = accountSchema.safeParse(req.body);
    if (!parsed.success) throw invalid(parsed);
    const data = parsed.data;
    const details = vault.DETAILS[data.method].strict().safeParse(data.details);
    if (!details.success) throw fieldError(details.error.flatten().fieldErrors);
    let tax = null;
    if (data.tax_id && data.tax_id.trim()) {
        const t = vault.taxId.safeParse(data.tax_id);
        if (!t.success) throw fieldError({ tax_id: t.error.issues.map((i) => i.message) });
        tax = t.data;
    }
    const creator = await myCreator(req);
    const binding = `creator:${creator.id}`;
    const fields = {
        method: data.method, holder_name: data.holder_name, country: data.country, currency: data.currency,
        details_sealed: vault.seal(details.data, binding), summary: vault.summarise(data.method, details.data),
        tax_id_sealed: tax ? vault.seal(tax, binding) : null, tax_id_summary: tax ? vault.maskTax(tax) : null,
        // Any change must be checked again before money goes to it.
        status: 'to_check', checked_by: null, checked_at: null, check_note: null,
    };
    const row = await db.sequelize.transaction(async (t) => {
        const existing = await db.MediaPayoutAccount.findOne({ where: { creator_id: creator.id }, transaction: t, lock: t.LOCK.UPDATE });
        const saved = existing ? await existing.update(fields, { transaction: t }) : await db.MediaPayoutAccount.create({ creator_id: creator.id, ...fields }, { transaction: t });
        await audit.record(asCreator(req), {
            action: existing ? 'payout_account.changed' : 'payout_account.added', targetType: 'payout_account', targetId: saved.id,
            before: existing ? { method: existing.method, summary: existing.summary } : null, after: { method: fields.method, summary: fields.summary },
        }, t);
        return saved;
    });
    // If someone else got into the account and changed where money goes, the creator hears about it.
    await notify(creator.email, 'Your payout details were changed',
        `Your payout details on Baalvion Media were saved (${fields.summary}). Our finance team will check them before your next payout. If you did not do this, contact support immediately.`);
    return sendSuccess(req, res, publicView(row));
});

exports.list = handler(async (req, res) => {
    const rows = await findPage(req, res, db.MediaPayoutAccount, { search: ['holder_name', 'summary'], sortable: ['updated_at', 'status'],
        // Sent back and waiting ones first ('rejected' < 'to_check' < 'verified'), newest change first within each.
        order: [['status', 'ASC'], ['updated_at', 'DESC']] });
    const creators = await db.MediaCreator.findAll({ where: { id: rows.map((r) => r.creator_id) }, attributes: ['id', 'display_name', 'email'] });
    const byId = new Map(creators.map((c) => [c.id, c]));
    return sendSuccess(req, res, rows.map((r) => ({ ...publicView(r), creator_id: r.creator_id, creator_name: byId.get(r.creator_id)?.display_name })));
});

exports.reveal = handler(async (req, res) => {
    if (!vault.enabled()) throw off();
    const reason = z.string().trim().min(3).max(200).safeParse(req.body && req.body.reason);
    if (!reason.success) throw fieldError({ reason: ['Say why you need the full details'] });
    const row = await db.MediaPayoutAccount.scope('withSecrets').findByPk(idOf(req));
    if (!row) throw notFound('Payout details');
    const binding = `creator:${row.creator_id}`;
    const result = {
        ...publicView(row), details: vault.unseal(row.details_sealed, binding),
        tax_id: row.tax_id_sealed ? vault.unseal(row.tax_id_sealed, binding) : null,
    };
    await audit.record(req, { action: 'payout_account.revealed', targetType: 'payout_account', targetId: row.id, note: reason.data });
    res.set('Cache-Control', 'no-store');
    return sendSuccess(req, res, result);
});

exports.decide = handler(async (req, res) => {
    const parsed = z.object({ status: z.enum(['verified', 'rejected']), note: z.string().trim().max(500).optional(), updated_at: z.coerce.date() })
        .refine((d) => d.status !== 'rejected' || (d.note && d.note.length >= 3), { message: 'Tell the creator what is wrong', path: ['note'] })
        .safeParse(req.body);
    if (!parsed.success) throw invalid(parsed);
    const { status, note, updated_at: seen } = parsed.data;
    const row = await db.sequelize.transaction(async (t) => {
        const found = await db.MediaPayoutAccount.findByPk(idOf(req), { transaction: t, lock: t.LOCK.UPDATE });
        if (!found) throw notFound('Payout details');
        // The figures being checked are the ones the creator saw saved; a change since then starts over.
        if (seen.getTime() !== new Date(found.updatedAt).getTime()) {
            throw new AppError('CONFLICT', 'The creator changed these details while you were checking. Look again.', 409);
        }
        const before = { status: found.status };
        await found.update({ status, check_note: note || null, checked_by: String(req.auth.userId), checked_at: new Date() }, { transaction: t });
        await audit.record(req, { action: `payout_account.${status}`, targetType: 'payout_account', targetId: found.id, before, after: { status }, note: note || null }, t);
        return found;
    });
    if (status === 'rejected') {
        const creator = await db.MediaCreator.findByPk(row.creator_id, { attributes: ['email'] });
        if (creator) await notify(creator.email, 'Please check your payout details', `Our finance team could not use your payout details: ${note}. Sign in to your studio and update them.`);
    }
    return sendSuccess(req, res, publicView(row));
});

/** Creators in `ids` whose payout details are missing or not yet checked, for warnings before paying. */
exports.unchecked = async (ids, transaction) => {
    const unique = [...new Set(ids)];
    if (!unique.length) return [];
    const ok = await db.MediaPayoutAccount.findAll({ where: { creator_id: unique, status: 'verified' }, attributes: ['creator_id'], transaction });
    const verified = new Set(ok.map((r) => r.creator_id));
    const missing = unique.filter((id) => !verified.has(id));
    if (!missing.length) return [];
    const creators = await db.MediaCreator.findAll({ where: { id: missing }, attributes: ['id', 'display_name'], transaction });
    return creators.map((c) => ({ id: c.id, name: c.display_name }));
};
