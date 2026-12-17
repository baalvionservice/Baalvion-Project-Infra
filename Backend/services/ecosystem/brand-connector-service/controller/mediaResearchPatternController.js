'use strict';
// How a public channel posts and what works for it. About 3 YouTube units, kept for an hour.
const db = require('../models');
const research = require('../service/research');
const { patterns } = require('../service/channelPatterns');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');

const TTL = 3_600_000;
const cache = new Map();

exports.get = async (req, res, next) => {
    try {
        const ref = research.parseChannelRef(req.query.channel);
        const key = (ref.id || ref.handle).toLowerCase();
        const hit = cache.get(key);
        if (hit && hit.until > Date.now()) return sendSuccess(req, res, hit.data);
        let data;
        try {
            const api = research.makeApi(db, { scope: 'public' });
            const item = await research.resolve(api, ref);
            const snap = await research.takeSnapshot(api, item, Date.now());
            data = { channel: item.snippet.title, country: /^[A-Z]{2}$/.test(item.snippet.country ?? '') ? item.snippet.country : null, subs: snap.subs, ...patterns(snap.recent) };
        } catch (err) {
            if (err.code === 'QUOTA') throw new AppError('BUSY', 'We are at capacity for new lookups right now. Please try again later.', 503);
            throw err;
        }
        if (cache.size > 500) cache.clear();
        cache.set(key, { until: Date.now() + TTL, data });
        return sendSuccess(req, res, data);
    } catch (err) { return next(err); }
};
