'use strict';
// Headline numbers for any public channel, by link or @handle. About 3 YouTube units, and the answer is kept for an hour.
const db = require('../models');
const research = require('../service/research');
const { overview, readComments } = require('../service/channelOverview');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler } = require('../utils/handler');

const TTL = 3_600_000;
const cache = new Map();

/** The headline numbers of one public channel, kept for an hour. */
const lookup = async (ref) => {
    const key = (ref.id || ref.handle).toLowerCase();
    const hit = cache.get(key);
    if (hit && hit.until > Date.now()) return hit.data;
    let data;
    try {
        const api = research.makeApi(db, { scope: 'public' });
        const item = await research.resolve(api, ref);
        data = overview(item, await research.takeSnapshot(api, item, Date.now(), { details: true }));
    } catch (err) {
        if (err.code === 'QUOTA') throw new AppError('BUSY', 'We are at capacity for new lookups right now. Please try again later.', 503);
        throw err;
    }
    if (cache.size > 500) cache.clear();
    cache.set(key, { until: Date.now() + TTL, data });
    return data;
};
exports.lookup = lookup;

exports.get = handler(async (req, res) => sendSuccess(req, res, await lookup(research.parseChannelRef(req.query.channel))));

// What viewers wrote under one video. 1 YouTube unit, kept for an hour, never stored.
exports.comments = handler(async (req, res) => {
    const id = String(req.query.video ?? '');
    if (!/^[\w-]{11}$/.test(id)) throw new AppError('VALIDATION_ERROR', 'Choose a video.', 400);
    const key = `comments:${id}`;
    const hit = cache.get(key);
    if (hit && hit.until > Date.now()) return sendSuccess(req, res, hit.data);
    let data;
    try {
        const api = research.makeApi(db, { scope: 'public' });
        data = readComments((await api('commentThreads', { part: 'snippet', videoId: id, order: 'relevance', maxResults: '100', textFormat: 'plainText' })).items);
    } catch (err) {
        if (err.code === 'QUOTA') throw new AppError('BUSY', 'We are at capacity for new lookups right now. Please try again later.', 503);
        if (/commentsDisabled/.test(err.message)) throw new AppError('NOT_FOUND', 'Comments are turned off on this video.', 404);
        throw err;
    }
    if (cache.size > 500) cache.clear();
    cache.set(key, { until: Date.now() + TTL, data });
    return sendSuccess(req, res, data);
});
