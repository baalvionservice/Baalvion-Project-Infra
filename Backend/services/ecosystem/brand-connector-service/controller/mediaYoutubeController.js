'use strict';
const crypto = require('crypto');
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
    return sendSuccess(req, res, { url: youtube.authUrl(req.auth.userId) });
});

exports.finish = handler(async (req, res) => {
    requireSetup();
    const creator = await myCreator(req);
    const { code, state } = req.body || {};
    if (typeof code !== 'string' || !youtube.checkState(state, req.auth.userId)) {
        throw new AppError('VALIDATION_ERROR', 'This sign-in request has expired. Start again.', 400);
    }
    const channels = await youtube.fetchOwnChannels(code).catch((err) => { throw new AppError('BAD_GATEWAY', err.message, 502); });
    if (channels.length === 0) throw notFound('A YouTube channel on that Google account');
    const verified = [];
    for (const channel of channels) {
        const where = { platform: 'youtube', external_id: channel.id };
        const existing = await db.MediaChannel.findOne({ where });
        if (existing && existing.creator_id !== creator.id) {
            throw new AppError('CONFLICT', 'That channel is registered to another account. Contact support.', 409);
        }
        if (existing) await existing.update({ verified_at: new Date() });
        else {
            await db.MediaChannel.create({
                ...where, creator_id: creator.id, url: `https://www.youtube.com/channel/${channel.id}`,
                verification_code: `google-${crypto.randomBytes(6).toString('hex')}`, verified_at: new Date(),
            });
        }
        verified.push(channel);
    }
    return sendSuccess(req, res, { verified });
});
