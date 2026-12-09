'use strict';
// Creator business: deals, invoices, payments, a report, a public media kit and its enquiry inbox.
// Everything is limited to the signed-in user's own rows. Money is recorded by the creator; nothing here moves or verifies real money.
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const biz = require('../service/researchBusiness');
const money = require('../service/money');
const plans = require('../service/researchPlans');
const growth = require('../service/researchGrowth');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const me = (req) => String(req.auth.userId);
const parse = (schema, value) => { const p = schema.safeParse(value); if (!p.success) throw invalid(p); return p.data; };
const verified = (req) => { if (req.auth.emailVerified !== true) throw new AppError('EMAIL_NOT_VERIFIED', 'Please verify your email address first.', 403); };
const today = () => new Date().toISOString().slice(0, 10);
const text = (max) => z.string().max(max).regex(/^[^<>]*$/, 'Remove the < and > characters');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d)), 'Not a real date');
const currency = z.enum(biz.CURRENCIES);
const httpsUrl = z.string().url().max(400).refine((u) => /^https:\/\//.test(u), 'Use a link that starts with https://');
const amount = z.union([z.string(), z.number()]).transform(String).refine((v) => { const m = money.toMinor(v); return m !== null && m >= 0; }, 'Use a plain amount such as 1500 or 1500.50');
const minor = (v) => money.toMinor(String(v));
const SAFETY_CAP = 5000; // rows of one kind per person

// ---- business details ----
const profileSchema = z.object({ legal_name: text(160).trim().min(1), address: text(500).optional(), tax_id: text(60).optional(), payment_instructions: text(600).optional(), default_currency: currency.default('USD') });
exports.profile = handler(async (req, res) => sendSuccess(req, res, (await db.MediaResearchBusiness.findByPk(me(req), { raw: true })) || { default_currency: 'USD', legal_name: null }));
exports.saveProfile = handler(async (req, res) => {
    verified(req);
    const d = parse(profileSchema, req.body);
    const [row] = await db.MediaResearchBusiness.findOrCreate({ where: { user_id: me(req) }, defaults: { user_id: me(req), ...d } });
    await row.update(d);
    return sendSuccess(req, res, row);
});

// ---- deals ----
const checklist = z.array(z.object({ text: text(200).trim().min(1), done: z.boolean().default(false), due_on: date.optional() })).max(30);
const dealFields = {
    brand_name: text(160).trim().min(1), title: text(200).trim().min(1), status: z.enum(biz.DEAL_STATUSES), currency, fee: amount.nullable(),
    due_on: date.nullable(), deliverables: checklist, notes: text(3000).nullable(),
};
const dealIn = ({ fee, ...rest }) => ({ ...rest, ...(fee !== undefined ? { fee_minor: fee === null ? null : minor(fee) } : {}) });
const dealOut = (d) => ({ id: d.id, brand_name: d.brand_name, title: d.title, status: d.status, currency: d.currency, fee_minor: d.fee_minor === null ? null : Number(d.fee_minor), source: d.source, due_on: d.due_on, deliverables: d.deliverables, notes: d.notes, updated_at: d.updated_at });

exports.deals = handler(async (req, res) => {
    const rows = await db.MediaResearchDeal.findAll({ where: { user_id: me(req) }, order: [['updated_at', 'DESC']], limit: 1000 });
    return sendSuccess(req, res, { limit: (await plans.planFor(me(req))).businessDeals, items: rows.map(dealOut) });
});
exports.addDeal = handler(async (req, res) => {
    verified(req);
    const d = parse(z.object({ ...dealFields, status: dealFields.status.default('lead'), fee: dealFields.fee.optional(), due_on: dealFields.due_on.optional(), deliverables: checklist.default([]), notes: dealFields.notes.optional() }), req.body);
    const plan = await plans.planFor(me(req));
    if ((await db.MediaResearchDeal.count({ where: { user_id: me(req) } })) >= plan.businessDeals) throw new AppError('LIMIT', `The ${plan.name} plan allows ${plan.businessDeals} deals. Upgrade for more.`, 403);
    return sendSuccess(req, res, dealOut(await db.MediaResearchDeal.create({ ...dealIn(d), user_id: me(req), source: 'manual' })), 201);
});
const myDeal = async (req) => { const d = await db.MediaResearchDeal.findOne({ where: { id: idOf(req), user_id: me(req) } }); if (!d) throw notFound('Deal'); return d; };
exports.updateDeal = handler(async (req, res) => {
    const deal = await myDeal(req);
    const d = parse(z.object(dealFields).partial().strict(), req.body);
    if (d.currency && d.currency !== deal.currency && (await db.MediaResearchInvoice.count({ where: { deal_id: deal.id } }))) throw new AppError('CONFLICT', 'The currency cannot change once an invoice exists for this deal.', 409);
    await deal.update(dealIn(d));
    return sendSuccess(req, res, dealOut(deal));
});
exports.removeDeal = handler(async (req, res) => {
    const deal = await myDeal(req);
    if ((await db.MediaResearchInvoice.count({ where: { deal_id: deal.id } })) || (await db.MediaResearchPayment.count({ where: { deal_id: deal.id } }))) {
        throw new AppError('CONFLICT', 'This deal has invoices or payments, so it is kept for your records. Mark it as lost instead.', 409);
    }
    await deal.destroy();
    return sendSuccess(req, res, { removed: true });
});

// ---- Baalvion Media collaborations (existing marketplace): link, do not copy ----
const mediaCreator = (req) => db.MediaCreator.findOne({ where: { user_id: me(req) } });
exports.mediaInvites = handler(async (req, res) => {
    const creator = await mediaCreator(req);
    if (!creator) return sendSuccess(req, res, { linked: false, items: [], note: 'You are not a Baalvion Media network creator, so there is nothing to import. The marketplace at media.baalvion.com is where verified brands post paid briefs.' });
    const invites = await db.MediaInvite.findAll({ where: { creator_id: creator.id, status: 'accepted' } });
    const briefs = invites.length ? await db.MediaBrief.findAll({ where: { id: invites.map((i) => i.brief_id) } }) : [];
    const brands = briefs.length ? await db.MediaBrand.findAll({ where: { id: briefs.map((b) => b.brand_id) } }) : [];
    const have = new Set((await db.MediaResearchDeal.findAll({ where: { user_id: me(req), source: 'baalvion_media' }, attributes: ['source_ref'] })).map((d) => d.source_ref));
    return sendSuccess(req, res, {
        linked: true,
        items: invites.map((i) => { const b = briefs.find((x) => x.id === i.brief_id); const br = brands.find((x) => x.id === b.brand_id); return { invite_id: i.id, brand: br.company_name, title: b.title, fee: i.fee, currency: b.currency, deadline: b.deadline, imported: have.has(String(i.id)) }; }),
    });
});
exports.importInvite = handler(async (req, res) => {
    verified(req);
    const { invite_id: inviteId } = parse(z.object({ invite_id: z.number().int().positive() }), req.body);
    const creator = await mediaCreator(req);
    const invite = creator && (await db.MediaInvite.findOne({ where: { id: inviteId, creator_id: creator.id, status: 'accepted' } }));
    if (!invite) throw notFound('Collaboration');
    const brief = await db.MediaBrief.findByPk(invite.brief_id); const brand = await db.MediaBrand.findByPk(brief.brand_id);
    const cur = biz.CURRENCIES.includes(brief.currency) ? brief.currency : null;
    if (!cur) throw new AppError('CONFLICT', 'That brief uses a currency this tool does not support.', 409);
    if (await db.MediaResearchDeal.findOne({ where: { user_id: me(req), source: 'baalvion_media', source_ref: String(invite.id) } })) throw new AppError('CONFLICT', 'Already imported.', 409);
    const plan = await plans.planFor(me(req));
    if ((await db.MediaResearchDeal.count({ where: { user_id: me(req) } })) >= plan.businessDeals) throw new AppError('LIMIT', `The ${plan.name} plan allows ${plan.businessDeals} deals.`, 403);
    const deal = await db.MediaResearchDeal.create({ user_id: me(req), brand_name: brand.company_name, title: brief.title, status: 'agreed', currency: cur, fee_minor: minor(invite.fee), source: 'baalvion_media', source_ref: String(invite.id), due_on: brief.deadline });
    return sendSuccess(req, res, dealOut(deal), 201);
});

// ---- invoices ----
const lineSchema = z.object({ description: text(200).trim().min(1), qty: z.number().int().min(1).max(10_000).default(1), unit: amount });
const invoiceSchema = z.object({
    deal_id: z.number().int().positive().optional(), client_name: text(160).trim().min(1).optional(), client_address: text(500).optional(), currency: currency.optional(),
    lines: z.array(lineSchema).min(1).max(30), tax_label: text(30).optional(), tax_percent: z.number().min(0).max(50).default(0), issue_on: date.default(() => today()), due_on: date.optional(), notes: text(1000).optional(),
});
const invOut = (i, payments = []) => ({
    id: i.id, deal_id: i.deal_id, number: i.number, client_name: i.client_name, client_address: i.client_address, currency: i.currency, lines: i.lines, tax_label: i.tax_label, tax_bps: i.tax_bps,
    subtotal_minor: Number(i.subtotal_minor), tax_minor: Number(i.tax_minor), total_minor: Number(i.total_minor), issue_on: i.issue_on, due_on: i.due_on, status: i.status, notes: i.notes,
    seller: i.seller, ...biz.balance(i, payments),
});
const buildInvoice = async (req, d, deal) => {
    const lines = d.lines.map((l) => ({ description: l.description, qty: l.qty, unit_minor: minor(l.unit) }));
    const bps = Math.round(d.tax_percent * 100);
    return { client_name: d.client_name || (deal && deal.brand_name), client_address: d.client_address || null, currency: d.currency || (deal && deal.currency) || 'USD', lines, tax_label: d.tax_label || null, tax_bps: bps, ...biz.invoiceTotals(lines, bps), issue_on: d.issue_on, due_on: d.due_on || null, notes: d.notes || null };
};
exports.invoices = handler(async (req, res) => {
    const rows = await db.MediaResearchInvoice.findAll({ where: { user_id: me(req) }, order: [['id', 'DESC']], limit: 500 });
    const pays = (await db.MediaResearchPayment.findAll({ where: { user_id: me(req) } })).map((p) => p.get({ plain: true }));
    return sendSuccess(req, res, rows.map((i) => invOut(i, pays)));
});
exports.createInvoice = handler(async (req, res) => {
    verified(req);
    const d = parse(invoiceSchema, req.body);
    const profile = await db.MediaResearchBusiness.findByPk(me(req));
    if (!profile || !profile.legal_name) throw new AppError('CONFLICT', 'Add your business details first. They are printed on the invoice.', 409);
    if ((await db.MediaResearchInvoice.count({ where: { user_id: me(req) } })) >= SAFETY_CAP) throw new AppError('LIMIT', 'Invoice limit reached.', 403);
    const deal = d.deal_id ? await db.MediaResearchDeal.findOne({ where: { id: d.deal_id, user_id: me(req) } }) : null;
    if (d.deal_id && !deal) throw notFound('Deal');
    const built = await buildInvoice(req, d, deal);
    if (!built.client_name) throw new AppError('VALIDATION_ERROR', 'Say who the invoice is for.', 400);
    if (deal && deal.currency !== built.currency) throw new AppError('VALIDATION_ERROR', 'The invoice currency must match the deal\'s currency.', 400);
    if (Number.isNaN(built.total_minor) || built.total_minor > 99_999_999_999) throw new AppError('VALIDATION_ERROR', 'The total is too large.', 400);
    const inv = await db.sequelize.transaction(async (transaction) => {
        // The counter is locked so two invoices created at once never share a number.
        const biz2 = await db.MediaResearchBusiness.findByPk(me(req), { transaction, lock: transaction.LOCK.UPDATE });
        const number = `INV-${String(biz2.next_invoice_no).padStart(4, '0')}`;
        await biz2.update({ next_invoice_no: biz2.next_invoice_no + 1 }, { transaction });
        return db.MediaResearchInvoice.create({ ...built, user_id: me(req), deal_id: deal ? deal.id : null, number, seller: { legal_name: biz2.legal_name, address: biz2.address, tax_id: biz2.tax_id, payment_instructions: biz2.payment_instructions } }, { transaction });
    });
    return sendSuccess(req, res, invOut(inv), 201);
});
const myInvoice = async (req) => { const i = await db.MediaResearchInvoice.findOne({ where: { id: idOf(req), user_id: me(req) } }); if (!i) throw notFound('Invoice'); return i; };
exports.invoice = handler(async (req, res) => {
    const inv = await myInvoice(req);
    const pays = (await db.MediaResearchPayment.findAll({ where: { user_id: me(req), invoice_id: inv.id } })).map((p) => p.get({ plain: true }));
    return sendSuccess(req, res, { ...invOut(inv, pays), payments: pays.map((p) => ({ id: p.id, amount_minor: Number(p.amount_minor), received_on: p.received_on, method: p.method, reference: p.reference })) });
});
/** Drafts can be rewritten. Once sent, an invoice is a record and can only be paid or voided. */
exports.updateInvoice = handler(async (req, res) => {
    const inv = await myInvoice(req);
    if (inv.status !== 'draft') throw new AppError('CONFLICT', 'A sent invoice cannot be changed. Void it and make a new one.', 409);
    const d = parse(invoiceSchema.omit({ deal_id: true }), req.body);
    await inv.update(await buildInvoice(req, { ...d, currency: d.currency || inv.currency, client_name: d.client_name || inv.client_name, client_address: d.client_address ?? inv.client_address, issue_on: req.body && req.body.issue_on ? d.issue_on : String(inv.issue_on).slice(0, 10) }, null));
    return sendSuccess(req, res, invOut(inv));
});
exports.setInvoiceStatus = handler(async (req, res) => {
    const inv = await myInvoice(req);
    const { status } = parse(z.object({ status: z.enum(['sent', 'void']) }), req.body);
    const pays = await db.MediaResearchPayment.count({ where: { user_id: me(req), invoice_id: inv.id } });
    if (status === 'sent' && inv.status !== 'draft') throw new AppError('CONFLICT', 'Only a draft can be marked as sent.', 409);
    if (status === 'void' && (inv.status === 'void' || pays)) throw new AppError('CONFLICT', pays ? 'An invoice with payments cannot be voided. Remove the payments first.' : 'Already void.', 409);
    await inv.update({ status });
    if (status === 'sent' && inv.deal_id) await db.MediaResearchDeal.update({ status: 'invoiced' }, { where: { id: inv.deal_id, user_id: me(req), status: { [Op.in]: ['agreed', 'delivered'] } } });
    return sendSuccess(req, res, invOut(inv));
});

// ---- payments (recorded by the creator) ----
const paymentSchema = z.object({
    invoice_id: z.number().int().positive().optional(), deal_id: z.number().int().positive().optional(), amount: amount, currency: currency.optional(),
    received_on: date.default(() => today()), method: text(40).optional(), reference: text(80).optional(), note: text(300).optional(),
});
const settleInvoice = async (userId, invoiceId) => {
    const inv = await db.MediaResearchInvoice.findByPk(invoiceId);
    if (!inv) return;
    const pays = (await db.MediaResearchPayment.findAll({ where: { user_id: userId, invoice_id: invoiceId } })).map((p) => p.get({ plain: true }));
    const next = biz.nextInvoiceStatus(inv, pays);
    if (next !== inv.status) await inv.update({ status: next });
    if (inv.deal_id) {
        if (next === 'paid') await db.MediaResearchDeal.update({ status: 'paid' }, { where: { id: inv.deal_id, user_id: userId, status: { [Op.in]: ['agreed', 'delivered', 'invoiced'] } } });
        else await db.MediaResearchDeal.update({ status: 'invoiced' }, { where: { id: inv.deal_id, user_id: userId, status: 'paid' } });
    }
};
exports.payments = handler(async (req, res) => sendSuccess(req, res, (await db.MediaResearchPayment.findAll({ where: { user_id: me(req) }, order: [['received_on', 'DESC'], ['id', 'DESC']], limit: 1000 }))
    .map((p) => ({ id: p.id, invoice_id: p.invoice_id, deal_id: p.deal_id, amount_minor: Number(p.amount_minor), currency: p.currency, received_on: p.received_on, method: p.method, reference: p.reference, note: p.note }))));
exports.addPayment = handler(async (req, res) => {
    verified(req);
    const d = parse(paymentSchema, req.body);
    if (d.received_on > today()) throw new AppError('VALIDATION_ERROR', 'A payment cannot be dated in the future.', 400);
    if ((await db.MediaResearchPayment.count({ where: { user_id: me(req) } })) >= SAFETY_CAP) throw new AppError('LIMIT', 'Payment record limit reached.', 403);
    let cur = d.currency; let dealId = d.deal_id || null; const invoice = d.invoice_id ? await db.MediaResearchInvoice.findOne({ where: { id: d.invoice_id, user_id: me(req) } }) : null;
    if (d.invoice_id && !invoice) throw notFound('Invoice');
    if (invoice) {
        if (!['sent', 'paid'].includes(invoice.status)) throw new AppError('CONFLICT', 'Mark the invoice as sent before recording a payment against it.', 409);
        if (cur && cur !== invoice.currency) throw new AppError('VALIDATION_ERROR', 'The payment currency must match the invoice.', 400);
        cur = invoice.currency; dealId = invoice.deal_id;
    }
    if (dealId && !(await db.MediaResearchDeal.findOne({ where: { id: dealId, user_id: me(req) } }))) throw notFound('Deal');
    if (!cur) throw new AppError('VALIDATION_ERROR', 'Choose a currency.', 400);
    const cents = minor(d.amount);
    if (cents <= 0) throw new AppError('VALIDATION_ERROR', 'The amount must be more than zero.', 400);
    const row = await db.MediaResearchPayment.create({ user_id: me(req), invoice_id: invoice ? invoice.id : null, deal_id: dealId, amount_minor: cents, currency: cur, received_on: d.received_on, method: d.method || null, reference: d.reference || null, note: d.note || null });
    if (invoice) await settleInvoice(me(req), invoice.id);
    return sendSuccess(req, res, { id: row.id, amount_minor: cents, currency: cur }, 201);
});
exports.removePayment = handler(async (req, res) => {
    const row = await db.MediaResearchPayment.findOne({ where: { id: idOf(req), user_id: me(req) } });
    if (!row) throw notFound('Payment');
    await row.destroy();
    if (row.invoice_id) await settleInvoice(me(req), row.invoice_id);
    return sendSuccess(req, res, { removed: true });
});

// ---- estimate and report ----
exports.estimate = handler(async (req, res) => {
    const d = parse(z.object({ typical_views: z.number().int().min(0).max(1_000_000_000), cpm_low: z.number().min(0).max(1000), cpm_high: z.number().min(0).max(1000) }).refine((x) => x.cpm_low <= x.cpm_high, { message: 'Low must not be above high', path: ['cpm_low'] }), req.body);
    return sendSuccess(req, res, biz.estimate(d));
});
exports.report = handler(async (req, res) => {
    const year = Math.min(2100, Math.max(2000, Number(req.query.year) || new Date().getUTCFullYear()));
    const w = { user_id: me(req) };
    const [deals, invoices, payments] = await Promise.all([db.MediaResearchDeal, db.MediaResearchInvoice, db.MediaResearchPayment].map(async (m) => (await m.findAll({ where: w })).map((r) => r.get({ plain: true }))));
    let earnings = [];
    const creator = await mediaCreator(req);
    if (creator) {
        const rows = await db.MediaEarning.findAll({ where: { creator_id: creator.id } });
        const batches = rows.length ? await db.MediaPayoutBatch.findAll({ where: { id: rows.map((r) => r.batch_id).filter(Boolean) } }) : [];
        const state = new Map(batches.map((b) => [b.id, b.status]));
        earnings = rows.map((r) => ({ currency: r.currency, net_minor: r.net_minor, paid: state.get(r.batch_id) === 'paid' }));
    }
    return sendSuccess(req, res, biz.report({ deals, invoices, payments, earnings, today: today(), year }));
});

// ---- media kit (owner side) ----
const kitSchema = z.object({
    handle: z.string().trim().toLowerCase().refine(biz.validHandle, 'Use 3 to 30 lowercase letters, numbers or single hyphens. Some words are reserved.'),
    display_name: text(80).trim().min(1), tagline: text(140).optional(), bio: text(1500).optional(), country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).optional(),
    languages: z.array(z.string().trim().toLowerCase().regex(/^[a-z]{2,3}$/)).max(8).default([]), categories: z.array(text(40).trim().min(1)).max(8).default([]),
    availability: z.enum(['open', 'limited', 'closed']).default('open'),
    links: z.array(z.object({ label: text(40).trim().min(1), url: httpsUrl })).max(8).default([]),
    past_work: z.array(z.object({ brand: text(100).trim().min(1), note: text(300).optional(), url: httpsUrl.optional() })).max(12).default([]),
    rates: z.array(z.object({ label: text(80).trim().min(1), amount: amount, currency })).max(10).default([]),
    show_connections: z.array(z.number().int().positive()).max(5).default([]),
});
const kitOut = (k) => ({ ...k.get({ plain: true }), rates: (k.rates || []).map((r) => ({ label: r.label, amount_minor: r.amount_minor, currency: r.currency })) });
exports.kit = handler(async (req, res) => {
    const k = await db.MediaResearchKit.findByPk(me(req));
    const conns = (await db.MediaResearchConnection.findAll({ where: { user_id: me(req) }, attributes: ['id', 'title'] })).map((c) => ({ id: c.id, title: c.title }));
    return sendSuccess(req, res, { kit: k ? kitOut(k) : null, connections: conns, public_url: k ? `/kit/${k.handle}` : null });
});
exports.saveKit = handler(async (req, res) => {
    verified(req);
    const d = parse(kitSchema, req.body);
    if (d.show_connections.length) {
        const ok = await db.MediaResearchConnection.count({ where: { user_id: me(req), id: d.show_connections } });
        if (ok !== d.show_connections.length) throw new AppError('VALIDATION_ERROR', 'You can only show channels you connected yourself.', 400);
    }
    const taken = await db.MediaResearchKit.findOne({ where: { handle: d.handle, user_id: { [Op.ne]: me(req) } } });
    if (taken) throw new AppError('CONFLICT', 'That address is taken. Choose another.', 409);
    const row = { ...d, rates: d.rates.map((r) => ({ label: r.label, amount_minor: minor(r.amount), currency: r.currency })), country: d.country || null, tagline: d.tagline || null, bio: d.bio || null };
    const k = await db.MediaResearchKit.findByPk(me(req));
    if (k) await k.update(row); else await db.MediaResearchKit.create({ ...row, user_id: me(req), published: false });
    return sendSuccess(req, res, kitOut(await db.MediaResearchKit.findByPk(me(req))), k ? 200 : 201);
});
exports.publishKit = handler(async (req, res) => {
    verified(req);
    const { published } = parse(z.object({ published: z.boolean() }), req.body);
    const k = await db.MediaResearchKit.findByPk(me(req));
    if (!k) throw new AppError('CONFLICT', 'Save your media kit first.', 409);
    await k.update({ published });
    return sendSuccess(req, res, { published, public_url: `/kit/${k.handle}` });
});

// ---- enquiries (owner side) ----
exports.enquiries = handler(async (req, res) => {
    const rows = await db.MediaResearchKitEnquiry.findAll({ where: { kit_user_id: me(req) }, order: [['created_at', 'DESC']], limit: 300 });
    return sendSuccess(req, res, { note: 'Senders are not verified. Anyone can fill in the form. Check who they are before you share anything or sign anything.', items: rows.map((e) => ({ id: e.id, from_name: e.from_name, from_email: e.from_email, company: e.company, budget_note: e.budget_note, message: e.message, status: e.status, at: e.created_at })) });
});
exports.setEnquiry = handler(async (req, res) => {
    const { status } = parse(z.object({ status: z.enum(['new', 'read', 'replied', 'archived', 'spam']) }), req.body);
    const e = await db.MediaResearchKitEnquiry.findOne({ where: { id: idOf(req), kit_user_id: me(req) } });
    if (!e) throw notFound('Enquiry');
    await e.update({ status });
    return sendSuccess(req, res, { id: e.id, status });
});
exports.enquiryToDeal = handler(async (req, res) => {
    verified(req);
    const e = await db.MediaResearchKitEnquiry.findOne({ where: { id: idOf(req), kit_user_id: me(req) } });
    if (!e) throw notFound('Enquiry');
    if (await db.MediaResearchDeal.findOne({ where: { user_id: me(req), source: 'kit_enquiry', source_ref: String(e.id) } })) throw new AppError('CONFLICT', 'Already made into a deal.', 409);
    const plan = await plans.planFor(me(req));
    if ((await db.MediaResearchDeal.count({ where: { user_id: me(req) } })) >= plan.businessDeals) throw new AppError('LIMIT', `The ${plan.name} plan allows ${plan.businessDeals} deals.`, 403);
    const biz2 = await db.MediaResearchBusiness.findByPk(me(req));
    const deal = await db.MediaResearchDeal.create({ user_id: me(req), brand_name: e.company || e.from_name, title: `Enquiry from ${e.from_name}`.slice(0, 200), status: 'lead', currency: (biz2 && biz2.default_currency) || 'USD', source: 'kit_enquiry', source_ref: String(e.id), notes: `${e.message}\n\nContact: ${e.from_name} <${e.from_email}> (not verified)`.slice(0, 3000) });
    await e.update({ status: 'read' });
    return sendSuccess(req, res, dealOut(deal), 201);
});
exports.removeEnquiry = handler(async (req, res) => {
    if (!(await db.MediaResearchKitEnquiry.destroy({ where: { id: idOf(req), kit_user_id: me(req) } }))) throw notFound('Enquiry');
    return sendSuccess(req, res, { removed: true });
});

// ---- public side (no sign-in) ----
// The shared handler reads req.auth on writes, and there is no sign-in here, so public routes use this plain one.
const open = (fn) => async (req, res, next) => { try { return await fn(req, res); } catch (err) { return next(err); } };
const stats = async (kit) => {
    if (!kit.show_connections.length) return [];
    const since = new Date(Date.now() - 28 * 86_400_000).toISOString().slice(0, 10);
    const conns = await db.MediaResearchConnection.findAll({ where: { user_id: kit.user_id, id: kit.show_connections }, attributes: ['id', 'title', 'last_synced_at'] });
    const out = [];
    for (const c of conns) {
        const days = await db.MediaResearchConnectionDay.findAll({ where: { connection_id: c.id, day: { [Op.gte]: since } }, raw: true });
        if (days.length) out.push({ channel: c.title, views_last_28_days: days.reduce((a, r) => a + Number(r.views), 0), days_with_data: days.length, as_of: c.last_synced_at, source: 'YouTube Analytics, connected by the creator' });
    }
    return out;
};
exports.publicKit = open(async (req, res) => {
    const handle = String(req.params.handle || '').toLowerCase().slice(0, 30);
    const k = await db.MediaResearchKit.findOne({ where: { handle, published: true } });
    if (!k) throw notFound('Media kit');
    return sendSuccess(req, res, biz.publicKit({ ...k.get({ plain: true }), rates: k.rates }, await stats(k)));
});
const enquirySchema = z.object({
    name: text(100).trim().min(1), email: z.string().trim().email().max(254), company: text(120).optional(), budget_note: text(120).optional(), message: text(2000).trim().min(20, 'Please write a little more so the creator can reply well.'),
    website: z.string().max(0).optional(), // a hidden field: only automated form-fillers complete it
});
exports.sendEnquiry = open(async (req, res) => {
    const d = parse(enquirySchema, req.body);
    const handle = String(req.params.handle || '').toLowerCase().slice(0, 30);
    const k = await db.MediaResearchKit.findOne({ where: { handle, published: true } });
    if (!k) throw notFound('Media kit');
    if (k.availability === 'closed') throw new AppError('CONFLICT', 'This creator is not taking new enquiries right now.', 409);
    const hash = growth.ipHash(req.ip);
    const dayAgo = new Date(Date.now() - 86_400_000);
    if (hash && (await db.MediaResearchKitEnquiry.count({ where: { ip_hash: hash, created_at: { [Op.gte]: dayAgo } } })) >= 5) throw new AppError('RATE_LIMITED', 'Too many messages from this connection today. Please try again tomorrow.', 429);
    if (hash && (await db.MediaResearchKitEnquiry.count({ where: { kit_user_id: k.user_id, ip_hash: hash, created_at: { [Op.gte]: dayAgo } } })) >= 2) throw new AppError('RATE_LIMITED', 'You have already written to this creator today.', 429);
    if ((await db.MediaResearchKitEnquiry.count({ where: { kit_user_id: k.user_id, status: { [Op.ne]: 'archived' } } })) >= 300) throw new AppError('CONFLICT', 'This creator\'s inbox is full right now.', 409);
    await db.MediaResearchKitEnquiry.create({ kit_user_id: k.user_id, from_name: d.name, from_email: d.email.toLowerCase(), company: d.company || null, budget_note: d.budget_note || null, message: d.message, ip_hash: hash });
    return sendSuccess(req, res, { sent: true, note: 'Your message was delivered to the creator\'s inbox. Baalvion does not guarantee a reply.' }, 201);
});

// ---- erase and export ----
exports.erase = async (userId) => {
    for (const m of ['MediaResearchPayment', 'MediaResearchInvoice', 'MediaResearchDeal', 'MediaResearchBusiness', 'MediaResearchKit']) await db[m].destroy({ where: { user_id: userId } });
    await db.MediaResearchKitEnquiry.destroy({ where: { kit_user_id: userId } });
};
exports.exportRows = async (userId) => {
    const plain = async (m, key = 'user_id') => (await db[m].findAll({ where: { [key]: userId }, raw: true })).map(({ id, user_id, kit_user_id, ip_hash, ...rest }) => rest);
    return {
        business_details: (await db.MediaResearchBusiness.findByPk(userId, { raw: true })) || null, deals: await plain('MediaResearchDeal'), invoices: await plain('MediaResearchInvoice'),
        payments: await plain('MediaResearchPayment'), media_kit: (await db.MediaResearchKit.findByPk(userId, { raw: true })) || null, kit_enquiries: await plain('MediaResearchKitEnquiry', 'kit_user_id'),
    };
};
