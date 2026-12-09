'use strict';
// A creator's media kit: what a brand needs to know before choosing them. The figures are the creator's own.
const { z } = require('zod');
const social = require('./socialProfiles');

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED'];
const AGES = ['13_17', '18_24', '25_34', '35_44', '45_plus'];
const GENDERS = ['female', 'male', 'other'];

const profile = z.object({
    ...social.profileShape,
    handle: z.string().trim().max(80).nullish(), monthly_views: social.count.nullish(), avg_likes: social.count.nullish(), avg_comments: social.count.nullish(),
    posts_per_month: z.number().int().min(0).max(5000).nullish(),
}).strict().refine(...social.rightAddress);

const share = z.number().min(0).max(100);
// A split is a part of one audience, so its shares cannot add up to more than the whole (1 is left for rounding).
const split = (keys) => z.object(Object.fromEntries(keys.map((k) => [k, share.nullish()]))).strict()
    .refine((v) => Object.values(v).reduce((n, x) => n + (x || 0), 0) <= 101, { message: 'These shares add up to more than 100%' });
const audience = z.object({
    countries: z.array(z.object({ code: z.string().trim().regex(/^[A-Za-z]{2}$/).toUpperCase(), percent: share }).strict()).max(5)
        .refine((v) => new Set(v.map((c) => c.code)).size === v.length, { message: 'A country is listed twice' })
        .refine((v) => v.reduce((n, c) => n + c.percent, 0) <= 101, { message: 'Country shares add up to more than 100%' }).optional(),
    languages: z.array(z.string().trim().min(2).max(30)).max(5).optional(),
    ages: split(AGES).optional(),
    genders: split(GENDERS).optional(),
}).strict();

const price = z.number().int().min(0).max(1_000_000_000).nullish();
const commercial = z.object({
    currency: z.enum(CURRENCIES).optional(),
    rate_post: price, rate_video: price, rate_story: price,
    brand_work: z.string().trim().max(1000).nullish(),
}).strict();

const kitSchema = z.object({
    platforms: z.array(profile).min(1).max(15),
    audience,
    commercial,
    // For Baalvion only: brands reach a creator through the platform, never around it.
    phone: z.union([z.literal(''), z.string().trim().regex(/^\+?[0-9][0-9 ()-]{5,22}$/, 'Enter a phone number with its country code')]).nullish(),
}).strict();

const withEngagement = (platforms) => (platforms ?? []).map((p) => ({ ...p, engagement_rate: social.engagementRate(p) }));

/** Everything a brand is allowed to learn about a creator. Contact details are not part of it. */
const publicCreator = (c) => ({
    id: c.id, display_name: c.display_name, channel_url: c.channel_url, niche: c.niche, country: c.country, bio: c.bio,
    total_followers: Number(c.total_followers || 0),
    platforms: withEngagement(c.platforms).map(({ platform, url, handle, followers, avg_views, monthly_views, posts_per_month, engagement_rate, source }) => (
        { platform, url, handle, followers, avg_views, monthly_views, posts_per_month, engagement_rate, source })),
    audience: c.audience ?? {},
    commercial: c.commercial ?? {},
    figures_checked_at: c.kit_checked_at ?? null,
});

module.exports = { kitSchema, publicCreator, withEngagement, CURRENCIES, AGES, GENDERS };
