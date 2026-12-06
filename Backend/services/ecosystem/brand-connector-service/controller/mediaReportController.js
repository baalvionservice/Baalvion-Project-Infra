'use strict';
const db = require('../models');
const vault = require('../service/vault');
const youtube = require('../service/youtube');
const figures = require('../service/youtubeStats');
const { sendingEnabled } = require('../service/mailer');
const { sendSuccess } = require('../utils/response');
const { handler } = require('../utils/handler');

const byStatus = async (model) => {
    const rows = await db[model].findAll({
        attributes: ['status', [db.sequelize.fn('COUNT', db.sequelize.col('id')), 'total']],
        group: ['status'],
        raw: true,
    });
    return Object.fromEntries(rows.map((r) => [r.status, Number(r.total)]));
};

// Counts of real records only. No estimates.
exports.summary = handler(async (req, res) => {
    const models = { creators: 'MediaCreator', brands: 'MediaBrand', briefs: 'MediaBrief', invitations: 'MediaInvite', tickets: 'MediaTicket', cases: 'MediaCase', payouts: 'MediaPayoutBatch', productions: 'MediaProduction' };
    const entries = await Promise.all(Object.entries(models).map(async ([key, model]) => [key, await byStatus(model)]));
    return sendSuccess(req, res, Object.fromEntries(entries));
});

exports.health = handler(async (req, res) => {
    let database = 'ok';
    try { await db.sequelize.authenticate(); } catch { database = 'unreachable'; }
    const paymentsState = async () => {
        try {
            const billing = require('../service/researchBilling');
            const source = await billing.keySource();
            if (source === 'none') return 'off (no keys)';
            return (await billing.enabled()) ? `on (keys from ${source})` : `keys from ${source}, no plan for sale yet`;
        } catch { return 'unknown'; }
    };
    return sendSuccess(req, res, {
        database,
        uptime_seconds: Math.round(process.uptime()),
        notices_waiting: await db.MediaOutbox.count({ where: { status: 'recorded' } }),
        integrations: {
            email_sending: sendingEnabled() ? 'on' : 'off',
            document_uploads: vault.enabled() ? 'on' : 'off',
            payout_details: require('../service/payoutDetails').enabled() ? 'on' : 'off',
            youtube_sign_in: youtube.enabled() ? 'configured' : 'not configured',
            youtube_public_figures: figures.enabled() ? 'configured' : 'not configured',
            youtube_cms: 'not granted',
            payments: await paymentsState(),
        },
    });
});
