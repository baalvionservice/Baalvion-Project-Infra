'use strict';
// Reads a channel's public figures with the YouTube Data API. It shows what anyone can see (name,
// subscribers, videos, total views), never the owner's private analytics. Off until
// YOUTUBE_API_KEY is set. Errors never carry the request address, which contains the key.
const { AppError } = require('../utils/errors');

const ENDPOINT = 'https://www.googleapis.com/youtube/v3/channels';

async function inspect(channelUrl) {
    const key = process.env.YOUTUBE_API_KEY;
    if (!key) throw new AppError('YOUTUBE_CHECK_OFF', 'The automatic YouTube check is not set up. Check the channel by hand.', 503);
    const path = new URL(channelUrl).pathname.slice(1);
    const query = new URLSearchParams({ part: 'snippet,statistics', key });
    if (path.startsWith('@')) query.set('forHandle', path);
    else query.set('id', path.replace('channel/', ''));

    let body;
    try {
        const res = await fetch(`${ENDPOINT}?${query}`, { signal: AbortSignal.timeout(10000) });
        if (!res.ok) throw new Error(`status ${res.status}`);
        body = await res.json();
    } catch {
        throw new AppError('YOUTUBE_UNAVAILABLE', 'YouTube could not be reached. Try again later.', 502);
    }
    const channel = body.items && body.items[0];
    if (!channel) throw new AppError('NOT_FOUND', 'YouTube has no channel at this address', 404);
    const stats = channel.statistics || {};
    return {
        title: channel.snippet.title,
        subscribers: stats.hiddenSubscriberCount ? null : Number(stats.subscriberCount || 0),
        videos: Number(stats.videoCount || 0),
        totalViews: Number(stats.viewCount || 0),
    };
}

module.exports = { inspect };
