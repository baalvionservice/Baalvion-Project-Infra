'use strict';
const db = require('../models');
const youtube = require('../service/youtube');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, notFound } = require('../utils/handler');

const myCreator = async (req) => {
    const creator = await db.MediaCreator.findOne({ where: { user_id: String(req.auth.userId) } });
    if (!creator) throw notFound('Creator profile');
    return creator;
};
const requireSetup = () => {
    if (!youtube.enabled()) throw new AppError('UNAVAILABLE', 'YouTube connection is not switched on yet', 503);
};

exports.start = handler(async (req, res) => {
    requireSetup();
    await myCreator(req);
    if (!req.body || req.body.consent !== true) throw new AppError('VALIDATION_ERROR', 'Please accept the privacy policy and terms first', 400);
    return sendSuccess(req, res, { url: youtube.authUrl(req.auth.userId) });
});

exports.finish = handler(async (req, res) => {
    requireSetup();
    const creator = await myCreator(req);
    const { code, state } = req.body || {};
    if (typeof code !== 'string' || !youtube.checkState(state, req.auth.userId)) {
        throw new AppError('VALIDATION_ERROR', 'This sign-in request has expired. Start again.', 400);
    }
    const owned = new Set(await youtube.fetchOwnChannels(code).catch((err) => { throw new AppError('BAD_GATEWAY', err.message, 502); }));
    // Only channels the creator already entered are checked; nothing from Google is stored.
    const registered = await db.MediaChannel.findAll({ where: { creator_id: creator.id, platform: 'youtube' } });
    const matches = registered.filter((c) => owned.has(c.external_id));
    if (matches.length === 0) {
        throw new AppError('NOT_FOUND', 'None of the channel IDs you added belongs to that Google account. Add the ID that starts with UC, then try again.', 404);
    }
    for (const channel of matches) await channel.update({ verified_at: new Date() });
    return sendSuccess(req, res, { verified: matches.map((c) => c.external_id) });
});
