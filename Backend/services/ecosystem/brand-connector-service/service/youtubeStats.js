'use strict';
// Public channel figures from the YouTube Data API. They need only an API key: no sign-in by the
// creator and no partnership. Nothing is stored; figures are held in memory for a few hours.
const URL_BASE = 'https://www.googleapis.com/youtube/v3/channels';
const KEEP_FOR = 6 * 60 * 60_000;
// A real channel ID. Handles and other text are never sent to YouTube.
const CHANNEL_ID = /^UC[\w-]{22}$/;
const BATCH = 50;

const key = () => process.env.MEDIA_YOUTUBE_API_KEY || '';
const enabled = () => Boolean(key());
const cache = new Map();

const read = (item) => ({
    // YouTube lets an owner hide the subscriber count; show nothing rather than zero.
    subscribers: item.statistics.hiddenSubscriberCount ? null : Number(item.statistics.subscriberCount),
    views: Number(item.statistics.viewCount),
    videos: Number(item.statistics.videoCount),
});

/** { channelId: { subscribers, views, videos } } for the IDs YouTube knows. Failures leave gaps. */
const statsFor = async (ids, { fetcher = fetch, now = Date.now() } = {}) => {
    if (!enabled()) return {};
    const wanted = [...new Set(ids.filter((id) => CHANNEL_ID.test(id)))];
    const missing = wanted.filter((id) => !(cache.get(id)?.until > now));
    for (let i = 0; i < missing.length; i += BATCH) {
        const batch = missing.slice(i, i + BATCH);
        try {
            // The key travels in a header so it cannot end up in a logged address.
            const response = await fetcher(`${URL_BASE}?part=statistics&maxResults=${BATCH}&id=${batch.join(',')}`, {
                headers: { 'X-Goog-Api-Key': key() },
                signal: AbortSignal.timeout(8000),
            });
            if (!response.ok) throw new Error(`YouTube answered ${response.status}`);
            const { items = [] } = await response.json();
            const found = new Map(items.map((item) => [item.id, read(item)]));
            for (const id of batch) cache.set(id, { until: now + KEEP_FOR, value: found.get(id) || null });
        } catch (err) {
            console.error('[BaalvionMedia] channel figures unavailable:', err.message);
        }
    }
    return Object.fromEntries(wanted.map((id) => [id, cache.get(id)?.value]).filter(([, value]) => value));
};

module.exports = { enabled, statsFor, clear: () => cache.clear() };
