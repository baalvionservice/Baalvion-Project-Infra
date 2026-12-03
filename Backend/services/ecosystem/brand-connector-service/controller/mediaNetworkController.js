'use strict';
// The network dashboard. Every figure is counted from stored records; each part is included
// only if the role may already see those records elsewhere.
const { Op, fn, col, literal } = require('sequelize');
const db = require('../models');
const { reconcile, currenciesInUse } = require('./mediaFinanceController');
const { sendSuccess } = require('../utils/response');
const { handler } = require('../utils/handler');

const MONTHS = 12;
const TOP = 10;
const total = (column) => fn('COALESCE', fn('SUM', col(column)), 0);
// Platform entries are referenced "YYYY-MM:channel".
const period = literal('LEFT(reference, 7)');

const money = async (currency) => {
    const where = { source: 'platform', currency };
    const months = (await db.MediaEarning.findAll({
        attributes: [[period, 'period'], [total('gross_minor'), 'gross'], [total('commission_minor'), 'ours'], [total('net_minor'), 'creators']],
        where, group: [period], order: [[period, 'DESC']], limit: MONTHS, raw: true,
    })).map((m) => ({ period: m.period, gross_minor: Number(m.gross), ours_minor: Number(m.ours), creators_minor: Number(m.creators) })).reverse();

    // Owed is everything earned by creators that is not yet in a paid batch.
    const paid = await db.MediaPayoutBatch.findAll({ where: { currency, status: 'paid' }, attributes: ['id'], raw: true });
    const unpaid = { currency, ...(paid.length ? { [Op.or]: [{ batch_id: null }, { batch_id: { [Op.notIn]: paid.map((b) => b.id) } }] } : {}) };
    const owed = await db.MediaEarning.findOne({ attributes: [[total('net_minor'), 'owed']], where: unpaid, raw: true });
    if (!months.length && !Number(owed.owed)) return null;

    const latest = months[months.length - 1]?.period;
    const top = latest
        ? await db.MediaEarning.findAll({ where: { ...where, reference: { [Op.like]: `${latest}:%` } }, order: [['gross_minor', 'DESC']], limit: TOP, raw: true })
        : [];
    const channels = await db.MediaChannel.findAll({ where: { external_id: top.map((e) => e.reference.slice(8)) }, raw: true });
    const creators = await db.MediaCreator.findAll({ where: { id: top.map((e) => e.creator_id) }, raw: true });
    const names = new Map(creators.map((c) => [c.id, c.display_name]));
    const checks = await reconcile(currency);
    return {
        currency,
        months,
        owed_minor: Number(owed.owed),
        top_channels: top.map((e) => {
            const channel = channels.find((c) => c.external_id === e.reference.slice(8));
            return {
                id: e.id, external_id: e.reference.slice(8), creator_name: names.get(e.creator_id) || null,
                gross_minor: Number(e.gross_minor), ours_minor: Number(e.commission_minor), share_bps: e.commission_bps,
                network_status: channel?.network_status || null,
                terms_accepted: Boolean(channel?.terms_accepted_at), platform: channel?.platform || null,
            };
        }),
        bank_check: checks.sort((a, b) => b.period.localeCompare(a.period))[0] || null,
    };
};

const channelCounts = async () => {
    const count = (where) => db.MediaChannel.count({ where });
    const [unverified, ready, invited, linked, termsPending] = await Promise.all([
        count({ verified_at: null }),
        count({ verified_at: { [Op.ne]: null }, network_status: 'none' }),
        count({ network_status: 'invited' }),
        count({ network_status: 'linked' }),
        count({ network_status: 'linked', platform: 'youtube', terms_accepted_at: null }),
    ]);
    return { unverified, ready, invited, linked, terms_pending: termsPending };
};

const caseCounts = async () => {
    const open = { status: { [Op.notIn]: ['resolved', 'closed'] } };
    const count = (extra) => db.MediaCase.count({ where: { ...open, ...extra } });
    const [all, strikes, claims, overdue] = await Promise.all([
        count({}),
        count({ kind: 'strike_received' }),
        count({ kind: ['claim_received', 'claim_release'] }),
        count({ deadline: { [Op.lt]: new Date().toISOString().slice(0, 10) } }),
    ]);
    return { open: all, strikes, claims, overdue };
};

exports.overview = handler(async (req, res) => {
    const can = (permission) => req.staff.permissions.includes(permission);
    const data = {};
    if (can('finance.read')) {
        data.money = (await Promise.all((await currenciesInUse()).map(money))).filter(Boolean);
        data.batches_to_approve = await db.MediaPayoutBatch.count({ where: { status: 'prepared' } });
    }
    if (can('network.read')) data.channels = await channelCounts();
    if (can('rights.read')) data.cases = await caseCounts();
    if (can('enquiry.membership.read')) data.new_applications = await db.Enquiry.count({ where: { type: 'membership', status: 'new' } });
    if (can('creator.read')) data.creators_in_screening = await db.MediaCreator.count({ where: { status: ['applied', 'screening'] } });
    return sendSuccess(req, res, data);
});
