'use strict';
// Records what is owed and who approved paying it. No money moves through this service.
const { z } = require('zod');
const db = require('../models');
const { findPage } = require('../utils/page');
const audit = require('../service/audit');
const { toMinor, split } = require('../service/money');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const { CURRENCIES, digitsOf } = require('../service/currencies');
const payoutAccounts = require('./mediaPayoutAccountController');

const currency = z.enum(CURRENCIES);
/** "with at most 2 decimals", or "in whole numbers" for currencies such as JPY. */
const decimalsRule = (code) => (digitsOf(code) === 0 ? `in whole numbers for ${code}` : `with at most ${digitsOf(code)} decimals for ${code}`);
const conflict = (message) => new AppError('CONFLICT', message, 409);
const bad = (message) => new AppError('VALIDATION_ERROR', message, 400);
const parse = (schema, value) => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw invalid(parsed);
    return parsed.data;
};
const names = async (rows) => {
    const creators = await db.MediaCreator.findAll({ where: { id: rows.map((r) => r.creator_id) } });
    const byId = new Map(creators.map((c) => [c.id, c.display_name]));
    return rows.map((r) => ({ ...r.toJSON(), creator_name: byId.get(r.creator_id) }));
};

const entrySchema = z.object({
    creator_id: z.coerce.number().int().positive(),
    source: z.enum(['campaign', 'platform', 'adjustment']),
    reference: z.string().trim().min(3).max(120),
    currency,
    gross: z.string(),
    commission_percent: z.coerce.number().min(0).max(100),
});

const buildEntry = (data, userId) => {
    const gross = toMinor(data.gross, data.currency);
    if (!gross) throw bad(`Amount must be a non-zero number ${decimalsRule(data.currency)}`);
    // Only a correction may take money away.
    if (gross < 0 && data.source !== 'adjustment') throw bad('Use an adjustment for a negative amount');
    const bps = Math.round(data.commission_percent * 100);
    return {
        creator_id: data.creator_id, source: data.source, reference: data.reference, currency: data.currency,
        gross_minor: gross, commission_bps: bps, ...split(gross, bps), created_by: String(userId),
    };
};

const insert = async (req, entry, transaction) => {
    if (await db.MediaEarning.findOne({ where: { source: entry.source, reference: entry.reference, creator_id: entry.creator_id }, transaction })) {
        throw conflict(`Reference ${entry.reference} is already recorded for this creator`);
    }
    const row = await db.MediaEarning.create(entry, { transaction });
    await audit.record(req, { action: 'earning.recorded', targetType: 'earning', targetId: row.id, after: { net_minor: entry.net_minor, currency: entry.currency } }, transaction);
    return row;
};

exports.earnings = handler(async (req, res) =>
    sendSuccess(req, res, await names(await findPage(req, res, db.MediaEarning, { search: ['reference'], statuses: false }))));

exports.myEarnings = handler(async (req, res) => {
    const creator = await db.MediaCreator.findOne({ where: { user_id: String(req.auth.userId) } });
    if (!creator) return sendSuccess(req, res, []);
    const rows = await db.MediaEarning.findAll({ where: { creator_id: creator.id }, order: [['id', 'DESC']], limit: 500 });
    const batches = await db.MediaPayoutBatch.findAll({ where: { id: rows.map((r) => r.batch_id).filter(Boolean) } });
    const state = new Map(batches.map((b) => [b.id, b.status]));
    return sendSuccess(req, res, rows.map((r) => ({
        id: r.id, source: r.source, reference: r.reference, currency: r.currency, gross_minor: r.gross_minor,
        commission_minor: r.commission_minor, net_minor: r.net_minor, paid: state.get(r.batch_id) === 'paid', created_at: r.created_at,
    })));
});

// A creator's totals per currency, added up by the database over every entry, not only the latest 500.
// Money in different currencies is never added together.
exports.myEarningsSummary = handler(async (req, res) => {
    const creator = await db.MediaCreator.findOne({ where: { user_id: String(req.auth.userId) } });
    if (!creator) return sendSuccess(req, res, []);
    const [rows] = await db.sequelize.query(
        `SELECT e.currency,
                COUNT(*)::int AS entries,
                COALESCE(SUM(e.net_minor), 0)::bigint AS earned_minor,
                COALESCE(SUM(CASE WHEN b.status = 'paid' THEN e.net_minor ELSE 0 END), 0)::bigint AS paid_minor,
                MAX(e.created_at) AS last_entry_at
           FROM brand.media_earnings e
           LEFT JOIN brand.media_payout_batches b ON b.id = e.batch_id
          WHERE e.creator_id = :creator
          GROUP BY e.currency
          ORDER BY e.currency`,
        { replacements: { creator: creator.id } },
    );
    return sendSuccess(req, res, rows.map((r) => {
        const earned = Number(r.earned_minor);
        const paid = Number(r.paid_minor);
        return { currency: r.currency, entries: r.entries, earned_minor: earned, paid_minor: paid, waiting_minor: earned - paid, last_entry_at: r.last_entry_at };
    }));
});

exports.addEarning = handler(async (req, res) => {
    const entry = buildEntry(parse(entrySchema, req.body), req.auth.userId);
    if (!(await db.MediaCreator.findByPk(entry.creator_id))) throw notFound('Creator');
    return sendSuccess(req, res, await db.sequelize.transaction((t) => insert(req, entry, t)), 201);
});

// Platform revenue report: lines of "channel id, amount". Commission comes from each channel's agreed share.
// All lines are recorded, or none.
exports.importRevenue = handler(async (req, res) => {
    const data = parse(z.object({ period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), currency, csv: z.string().min(3).max(200_000), dry_run: z.boolean() }), req.body);
    const lines = data.csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const channels = await db.MediaChannel.findAll({ where: { network_status: 'linked' } });
    const byId = new Map(channels.map((c) => [c.external_id, c]));
    const entries = [];
    const problems = [];
    const seen = new Set();
    lines.forEach((line, index) => {
        const [externalId, amount, extra] = line.split(',').map((s) => s.trim());
        const channel = byId.get(externalId);
        const gross = toMinor(amount, data.currency);
        if (extra !== undefined || !gross || gross < 0) problems.push(`Line ${index + 1}: expected "channel id,amount" ${decimalsRule(data.currency)}`);
        else if (!channel) problems.push(`Line ${index + 1}: ${externalId} is not a linked channel`);
        else if (seen.has(externalId)) problems.push(`Line ${index + 1}: ${externalId} appears twice`);
        else {
            seen.add(externalId);
            entries.push({
                creator_id: channel.creator_id, source: 'platform', reference: `${data.period}:${externalId}`, currency: data.currency,
                gross_minor: gross, commission_bps: channel.revenue_share_bps, ...split(gross, channel.revenue_share_bps), created_by: String(req.auth.userId),
            });
        }
    });
    const summary = { lines: lines.length, ready: entries.length, net_minor: entries.reduce((sum, e) => sum + e.net_minor, 0), problems };
    if (data.dry_run || problems.length) return sendSuccess(req, res, { ...summary, imported: 0 });
    await db.sequelize.transaction(async (t) => {
        for (const entry of entries) await insert(req, entry, t);
    });
    return sendSuccess(req, res, { ...summary, imported: entries.length }, 201);
});

// Each unpaid batch says which of its creators have no checked payout details, so nobody sends money blind.
exports.batches = handler(async (req, res) => {
    const rows = await findPage(req, res, db.MediaPayoutBatch, { search: ['payment_reference'] });
    const open = rows.filter((b) => b.status !== 'paid' && b.status !== 'rejected').map((b) => b.id);
    const earnings = open.length ? await db.MediaEarning.findAll({ where: { batch_id: open }, attributes: ['batch_id', 'creator_id'] }) : [];
    const unchecked = new Map((await payoutAccounts.unchecked(earnings.map((e) => e.creator_id))).map((c) => [c.id, c]));
    return sendSuccess(req, res, rows.map((b) => {
        const ids = new Set(earnings.filter((e) => e.batch_id === b.id).map((e) => e.creator_id));
        return { ...b.toJSON(), unchecked_creators: [...ids].filter((id) => unchecked.has(id)).map((id) => unchecked.get(id)) };
    }));
});

// Platform entries are referenced "YYYY-MM:channel". For each month, compares what the reports say
// with what actually arrived.
const reconcile = async (currency, transaction) => {
    const entries = await db.MediaEarning.findAll({ where: { source: 'platform', currency }, transaction });
    const receipts = await db.MediaReceipt.findAll({ where: { currency }, transaction });
    const periods = new Map();
    const at = (period) => {
        if (!periods.has(period)) periods.set(period, { period, currency, reported_minor: 0, received_minor: 0 });
        return periods.get(period);
    };
    for (const e of entries) at(String(e.reference).slice(0, 7)).reported_minor += Number(e.gross_minor);
    for (const r of receipts) at(r.period).received_minor += Number(r.amount_minor);
    return [...periods.values()].map((p) => ({
        ...p,
        difference_minor: p.received_minor - p.reported_minor,
        covered: p.received_minor > 0 && p.received_minor >= p.reported_minor,
    }));
};

const receiptSchema = z.object({
    period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    currency,
    amount: z.string(),
    bank_reference: z.string().trim().min(3).max(120),
    bank_currency: z.union([z.literal(''), currency]).optional(),
    bank_amount: z.string().optional(),
});

exports.reconcile = reconcile;
exports.CURRENCIES = currency.options;

/** Currencies that have any earnings or receipts. With dozens supported, screens only look at the ones in use. */
const currenciesInUse = async () => {
    const [rows] = await db.sequelize.query('SELECT currency FROM brand.media_earnings GROUP BY currency UNION SELECT currency FROM brand.media_receipts GROUP BY currency');
    return rows.map((r) => r.currency).filter((c) => currency.options.includes(c)).sort();
};
exports.currenciesInUse = currenciesInUse;

exports.receipts = handler(async (req, res) => {
    const all = await Promise.all((await currenciesInUse()).map((c) => reconcile(c)));
    const rows = all.flat().sort((a, b) => b.period.localeCompare(a.period));
    return sendSuccess(req, res, rows.map((r, index) => ({ id: index + 1, ...r })));
});

exports.addReceipt = handler(async (req, res) => {
    const data = parse(receiptSchema, req.body);
    const amount = toMinor(data.amount, data.currency);
    if (!amount || amount < 0) throw bad(`Enter the amount received, ${decimalsRule(data.currency)}`);
    const bankAmount = data.bank_amount && data.bank_currency ? toMinor(data.bank_amount, data.bank_currency) : null;
    if (data.bank_amount && (!bankAmount || bankAmount < 0 || !data.bank_currency)) throw bad('Give the bank amount together with its currency');
    if (await db.MediaReceipt.findOne({ where: { bank_reference: data.bank_reference } })) throw conflict('That bank reference is already recorded');
    const row = await db.sequelize.transaction(async (t) => {
        const created = await db.MediaReceipt.create({
            period: data.period, currency: data.currency, amount_minor: amount, bank_reference: data.bank_reference,
            bank_currency: bankAmount ? data.bank_currency : null, bank_amount_minor: bankAmount, recorded_by: String(req.auth.userId),
        }, { transaction: t });
        await audit.record(req, { action: 'receipt.recorded', targetType: 'receipt', targetId: created.id, after: { period: data.period, currency: data.currency, amount_minor: amount } }, t);
        return created;
    });
    return sendSuccess(req, res, row, 201);
});

// Finance confirms the brand's payment for one campaign entry arrived.
exports.confirmFunds = handler(async (req, res) => {
    const { bank_reference: reference } = parse(z.object({ bank_reference: z.string().trim().min(3).max(120) }), req.body);
    const row = await db.MediaEarning.findByPk(idOf(req));
    if (!row) throw notFound('Entry');
    if (row.source !== 'campaign' || row.funds_confirmed_by) throw conflict('This entry does not need confirming');
    if (row.created_by === String(req.auth.userId)) throw new AppError('FORBIDDEN', 'Someone other than the person who recorded it must confirm the money', 403);
    await db.sequelize.transaction(async (t) => {
        await row.update({ funds_reference: reference, funds_confirmed_by: String(req.auth.userId) }, { transaction: t });
        await audit.record(req, { action: 'earning.funds_confirmed', targetType: 'earning', targetId: row.id, after: { bank_reference: reference } }, t);
    });
    return sendSuccess(req, res, row);
});

exports.prepareBatch = handler(async (req, res) => {
    const data = parse(z.object({ currency }), req.body);
    const batch = await db.sequelize.transaction(async (t) => {
        // Rows are locked so two people preparing at once cannot include the same earnings.
        const unpaid = await db.MediaEarning.findAll({ where: { currency: data.currency, batch_id: null }, transaction: t, lock: t.LOCK.UPDATE });
        // Platform earnings wait until the platform's money for that month has arrived in full.
        const covered = new Set((await reconcile(data.currency, t)).filter((p) => p.covered).map((p) => p.period));
        const rows = unpaid.filter((r) => {
            if (r.source === 'platform') return covered.has(String(r.reference).slice(0, 7));
            // A brand's money must be confirmed entry by entry. Corrections need no money to arrive.
            return r.source !== 'campaign' || Boolean(r.funds_confirmed_by);
        });
        // A creator whose corrections outweigh their earnings is carried forward, not paid.
        const totals = new Map();
        for (const r of rows) totals.set(r.creator_id, (totals.get(r.creator_id) || 0) + Number(r.net_minor));
        const included = rows.filter((r) => totals.get(r.creator_id) > 0);
        const total = included.reduce((sum, r) => sum + Number(r.net_minor), 0);
        if (included.length === 0) {
            throw conflict(rows.length < unpaid.length
                ? `Nothing can be paid yet: the ${data.currency} money has not been confirmed as received`
                : `Nothing to pay in ${data.currency}`);
        }
        const created = await db.MediaPayoutBatch.create({ currency: data.currency, total_minor: total, prepared_by: String(req.auth.userId) }, { transaction: t });
        await db.MediaEarning.update({ batch_id: created.id }, { where: { id: included.map((r) => r.id) }, transaction: t });
        await audit.record(req, { action: 'payout.prepared', targetType: 'payout', targetId: created.id, after: { total_minor: total, currency: data.currency } }, t);
        return { ...created.toJSON(), unchecked_creators: await payoutAccounts.unchecked(included.map((r) => r.creator_id), t) };
    });
    return sendSuccess(req, res, batch, 201);
});

const loadBatch = async (req, transaction) => {
    const batch = await db.MediaPayoutBatch.findByPk(idOf(req), { transaction, lock: transaction.LOCK.UPDATE });
    if (!batch) throw notFound('Batch');
    return batch;
};

exports.decideBatch = handler(async (req, res) => {
    const { status } = parse(z.object({ status: z.enum(['approved', 'rejected']) }), req.body);
    const batch = await db.sequelize.transaction(async (t) => {
        const row = await loadBatch(req, t);
        if (row.status !== 'prepared') throw conflict(`This batch is already ${row.status}`);
        // Applies to everyone, super admins included.
        if (row.prepared_by === String(req.auth.userId)) throw new AppError('FORBIDDEN', 'You prepared this batch, so someone else must decide it', 403);
        await row.update({ status, approved_by: String(req.auth.userId) }, { transaction: t });
        if (status === 'rejected') await db.MediaEarning.update({ batch_id: null }, { where: { batch_id: row.id }, transaction: t });
        await audit.record(req, { action: `payout.${status}`, targetType: 'payout', targetId: row.id, after: { status } }, t);
        return row;
    });
    return sendSuccess(req, res, batch);
});

exports.markPaid = handler(async (req, res) => {
    const { payment_reference } = parse(z.object({ payment_reference: z.string().trim().min(3).max(200) }), req.body);
    const batch = await db.sequelize.transaction(async (t) => {
        const row = await loadBatch(req, t);
        if (row.status !== 'approved') throw conflict('Only an approved batch can be marked paid');
        await row.update({ status: 'paid', payment_reference }, { transaction: t });
        await audit.record(req, { action: 'payout.paid', targetType: 'payout', targetId: row.id, after: { status: 'paid', payment_reference } }, t);
        return row;
    });
    return sendSuccess(req, res, batch);
});
