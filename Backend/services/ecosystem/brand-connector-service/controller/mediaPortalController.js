'use strict';
// What creators and brands see about their own work. Internal notes and staff names never leave here.
const { Op } = require('sequelize');
const db = require('../models');
const youtube = require('../service/youtube');
const figures = require('../service/youtubeStats');
const { brandFor } = require('../service/brandAccess');
const { sendSuccess } = require('../utils/response');
const { handler, notFound } = require('../utils/handler');

const SHARED = ['id', 'title', 'kind', 'status', 'platform', 'due_date', 'publish_at', 'published_url'];

exports.creatorProductions = handler(async (req, res) => {
    const creator = await db.MediaCreator.findOne({ where: { user_id: String(req.auth.userId) } });
    if (!creator) return sendSuccess(req, res, []);
    const rows = await db.MediaProduction.findAll({
        attributes: SHARED,
        where: { creator_id: creator.id, status: { [Op.ne]: 'cancelled' } },
        order: [['due_date', 'ASC NULLS LAST'], ['id', 'DESC']],
        limit: 200,
    });
    return sendSuccess(req, res, rows);
});

// Lets the studio hide Google sign-in until it has been set up.
exports.youtubeStatus = handler(async (req, res) => sendSuccess(req, res, { enabled: youtube.enabled() }));

const youtubeIds = async (where) =>
    (await db.MediaChannel.findAll({ where: { platform: 'youtube', ...where }, attributes: ['external_id'], order: [['id', 'DESC']], limit: 500, raw: true }))
        .map((c) => c.external_id);

const sendStats = async (req, res, ids) => sendSuccess(req, res, { enabled: figures.enabled(), stats: await figures.statsFor(ids) });

exports.staffChannelStats = handler(async (req, res) => sendStats(req, res, await youtubeIds({})));

exports.creatorChannelStats = handler(async (req, res) => {
    const creator = await db.MediaCreator.findOne({ where: { user_id: String(req.auth.userId) } });
    return sendStats(req, res, creator ? await youtubeIds({ creator_id: creator.id }) : []);
});

/** One line per campaign, counted from invitations and submitted work. No audience figures. */
exports.brandReport = handler(async (req, res) => {
    const access = await brandFor(req);
    if (!access) throw notFound('Company');
    const briefs = await db.MediaBrief.findAll({ where: { brand_id: access.brand.id }, order: [['id', 'DESC']], limit: 200 });
    const invites = await db.MediaInvite.findAll({ where: { brief_id: briefs.map((b) => b.id) } });
    const work = await db.MediaDeliverable.findAll({ where: { invite_id: invites.map((i) => i.id) }, order: [['id', 'ASC']] });
    const creators = await db.MediaCreator.findAll({ where: { id: invites.map((i) => i.creator_id) }, attributes: ['id', 'display_name'] });
    const names = new Map(creators.map((c) => [c.id, c.display_name]));

    return sendSuccess(req, res, briefs.map((brief) => {
        const mine = invites.filter((i) => i.brief_id === brief.id);
        const accepted = mine.filter((i) => i.status === 'accepted');
        const submitted = work.filter((w) => mine.some((i) => i.id === w.invite_id));
        const approved = submitted.filter((w) => w.status === 'approved');
        return {
            id: brief.id, title: brief.title, status: brief.status, currency: brief.currency, budget: brief.budget, deadline: brief.deadline,
            invited: mine.length,
            accepted: accepted.length,
            // Summed in whole minor units so decimals stay exact.
            committed: (accepted.reduce((sum, i) => sum + Math.round(Number(i.fee) * 100), 0) / 100).toFixed(2),
            submitted: submitted.length,
            approved: approved.length,
            links: approved.map((w) => ({ creator: names.get(mine.find((i) => i.id === w.invite_id).creator_id) || '', link: w.link })),
        };
    }));
});
