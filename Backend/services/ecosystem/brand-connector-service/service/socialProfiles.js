'use strict';
// A person's social profiles and audience, as typed into an application or a creator's media kit.
// YouTube subscriber counts are read from YouTube. No other platform is checked: those figures are the person's own and are labelled so.
const { z } = require('zod');
const db = require('../models');
const research = require('./research');
const { AppError } = require('../utils/errors');

/** Platform -> the web addresses its profiles live on. An empty list accepts any https address. */
const PLATFORMS = {
    youtube: ['youtube.com'], instagram: ['instagram.com'], tiktok: ['tiktok.com'], facebook: ['facebook.com', 'fb.com'], x: ['x.com', 'twitter.com'],
    linkedin: ['linkedin.com'], threads: ['threads.net', 'threads.com'], snapchat: ['snapchat.com'], twitch: ['twitch.tv'], telegram: ['t.me', 'telegram.me'],
    whatsapp: ['whatsapp.com'], pinterest: ['pinterest.com', 'pin.it'], sharechat: ['sharechat.com'], other: [],
};
const onPlatform = (platform, address) => {
    let url; try { url = new URL(address); } catch { return false; }
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    const hosts = PLATFORMS[platform];
    const host = url.hostname.toLowerCase();
    return !hosts.length || hosts.some((h) => host === h || host.endsWith(`.${h}`));
};

// A loop, not a pattern: the text is the applicant's.
const trimSlashes = (text) => { let end = text.length; while (end > 0 && text[end - 1] === '/') end -= 1; return text.slice(0, end); };
const listedTwice = (profiles) => new Set(profiles.map((s) => trimSlashes(s.url.toLowerCase()))).size !== profiles.length;

const count = z.number().int().min(0).max(2_000_000_000);
const profileShape = { platform: z.enum(Object.keys(PLATFORMS)), url: z.string().trim().max(300), followers: count, avg_views: count.nullish() };
const rightAddress = [(s) => onPlatform(s.platform, s.url), { message: 'Use the full https:// link to your profile on that platform', path: ['url'] }];

/** Replaces a YouTube figure with YouTube's own. If YouTube cannot be asked right now, the person's figure stays, marked as theirs. */
const checkYouTube = async (entry) => {
    const own = { ...entry, source: 'self_reported' };
    if (entry.platform !== 'youtube' || !research.enabled()) return own;
    const ref = research.parseChannelRef(entry.url);
    let item;
    try { item = await research.resolve(research.makeApi(db, { scope: 'public' }), ref); } catch (err) {
        if (err.code === 'NOT_FOUND') throw new AppError('VALIDATION_ERROR', 'YouTube has no channel at that link.', 400);
        console.error('[BaalvionMedia] profile check:', err.message);
        return own;
    }
    const hidden = item.statistics?.hiddenSubscriberCount;
    return {
        ...entry, channel_id: item.id, title: String(item.snippet?.title ?? '').slice(0, 200), checked_at: new Date().toISOString(),
        ...(hidden ? { source: 'self_reported' } : { followers: Number(item.statistics?.subscriberCount ?? 0), source: 'youtube' }),
    };
};

/** Pure. Likes and comments on a typical post as a percentage of followers; null when there is nothing to work it out from. */
const engagementRate = (s) => (s.followers > 0 && (s.avg_likes != null || s.avg_comments != null)
    ? Math.round((((s.avg_likes || 0) + (s.avg_comments || 0)) / s.followers) * 10_000) / 100 : null);

module.exports = { PLATFORMS, onPlatform, listedTwice, count, profileShape, rightAddress, checkYouTube, engagementRate };
