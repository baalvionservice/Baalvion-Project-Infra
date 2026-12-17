'use strict';
const { z } = require('zod');

const CURRENCIES = ['USD'];
const MAX_FIGURE = 1e12;
const CATEGORIES = ['Gaming', 'Finance', 'Education', 'Entertainment', 'Tech', 'Music', 'Comedy', 'News', 'Lifestyle', 'Food', 'Travel',
    'Health & Fitness', 'Beauty & Fashion', 'Sports', 'Kids', 'Business', 'Automobile', 'Devotional', 'Vlogs', 'Other'];
const figure = z.coerce.number().int().min(0).max(MAX_FIGURE);
const text = (min, max) => z.string().trim().min(min).max(max);

// Each address is stored in one canonical form so the same account cannot be listed twice.
const PLATFORMS = [
    ['youtube', /^(?:www\.|m\.)?youtube\.com\/(@[A-Za-z0-9._-]{3,60}|channel\/UC[A-Za-z0-9_-]{22})\/?(?:[?#].*)?$/i,
        (p) => `https://www.youtube.com/${p.startsWith('@') ? p.toLowerCase() : `channel/${p.slice(8)}`}`],
    ['instagram', /^(?:www\.)?instagram\.com\/(?!(?:p|reel|reels|explore|stories|accounts)(?:[/?#]|$))([A-Za-z0-9._]{1,30})\/?(?:[?#].*)?$/i,
        (p) => `https://www.instagram.com/${p.toLowerCase()}/`],
    ['facebook', /^(?:www\.|m\.)?facebook\.com\/(profile\.php\?id=\d{5,20}|(?!(?:profile\.php|watch|groups|share|sharer|login|events)(?:[/?#]|$))[A-Za-z0-9.]{5,50})\/?(?:[?&#].*)?$/i,
        (p) => `https://www.facebook.com/${p.toLowerCase()}`],
    ['tiktok', /^(?:www\.)?tiktok\.com\/(@[A-Za-z0-9._]{2,24})\/?(?:[?#].*)?$/i,
        (p) => `https://www.tiktok.com/${p.toLowerCase()}`],
];

function parseAccountUrl(value) {
    const bare = String(value).replace(/^https?:\/\//i, '');
    for (const [platform, pattern, canonical] of PLATFORMS) {
        const m = pattern.exec(bare);
        if (m) return { platform, url: canonical(m[1]) };
    }
    return null;
}
const platformOf = (url) => (parseAccountUrl(url) || {}).platform || null;

const channelUrl = z.string().trim().max(200).transform((v, ctx) => {
    const found = parseAccountUrl(v);
    if (!found) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a YouTube, Instagram, Facebook or TikTok profile address' });
        return z.NEVER;
    }
    return found.url;
});

const sellerSchema = z.object({
    handle: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{2,29}$/, 'Use 3 to 30 letters, numbers or hyphens')
        .refine((h) => !['sell', 'listing', 'certificate', 'terms', 'orders'].includes(h), 'That store address is reserved'),
    displayName: text(2, 80),
    country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, 'Pick a country'),
    about: z.string().trim().max(600).optional().default(''),
    acceptTerms: z.literal(true, { errorMap: () => ({ message: 'Accept the seller terms' }) }),
});

const listingSchema = z.object({
    channelUrl,
    category: z.enum(CATEGORIES, { errorMap: () => ({ message: 'Pick a category' }) }),
    title: text(2, 120),
    niche: text(2, 60),
    language: text(2, 40),
    description: z.string().trim().max(2000).optional().default(''),
    subscribers: figure,
    videos: z.coerce.number().int().min(0).max(1e7),
    views90d: figure,
    watchHours90d: figure.optional().default(0),
    subscribersGained90d: figure,
    revenue90d: figure.optional().default(0),
    monetised: z.boolean().optional().default(false),
    price: z.coerce.number({ invalid_type_error: 'Enter the price as a number' }).int('Enter the price in whole numbers').min(1, 'Price must be at least 1').max(MAX_FIGURE),
    currency: z.enum(CURRENCIES).default('USD'),
});

const priceSchema = z.object({ price: z.coerce.number().int().min(1).max(MAX_FIGURE) });
// Spreadsheet upload and "approve selected". Each row is checked on its own with listingSchema.
const REQUIRED_FIGURES = ['subscribers', 'videos', 'views90d', 'subscribersGained90d', 'price'];
const bulkListingSchema = z.object({ rows: z.array(z.record(z.unknown())).min(1).max(50) });
const bulkApproveSchema = z.object({
    items: z.array(z.object({ id: z.string().uuid(), statsChecked: z.boolean().optional().default(false) })).min(1).max(20),
});

const MAX_PROOF_BYTES = 2_000_000;
const proofSchema = z.object({ image: z.string().max(2_800_000) });
const checkoutSchema = z.object({
    googleEmail: z.string().trim().toLowerCase().email('Enter the Google account email that should receive the channel').max(160),
    acceptTerms: z.literal(true, { errorMap: () => ({ message: 'Accept the terms' }) }),
});
const verifySchema = z.object({ paymentId: z.string().regex(/^pay_[A-Za-z0-9]+$/), signature: z.string().regex(/^[a-f0-9]{64}$/) });
const problemSchema = z.object({ note: z.string().trim().min(5, 'Say what went wrong').max(600) });
const payoutAccountSchema = z.object({ accountId: z.string().trim().regex(/^acc_[A-Za-z0-9]{8,30}$/, 'Enter the Razorpay linked account id, starting acc_') });
const EXTRA_PLATFORMS = ['instagram', 'facebook', 'tiktok'];
const platformRequestSchema = z.object({ platform: z.enum(EXTRA_PLATFORMS) });
const platformDecisionSchema = z.object({ platform: z.enum(EXTRA_PLATFORMS), enabled: z.boolean() });
const listingStatusSchema = z.object({ status: z.enum(['withdrawn', 'sold']) });
const requestSchema = z.object({ message: z.string().trim().max(600).optional().default('') });
const sellerReviewSchema = z.object({
    status: z.enum(['verified', 'rejected', 'suspended']),
    note: z.string().trim().max(500).optional().default(''),
}).refine((d) => d.status === 'verified' || d.note, { message: 'Give a reason', path: ['note'] });
const listingReviewSchema = z.object({
    status: z.enum(['approved', 'rejected']),
    note: z.string().trim().max(500).optional().default(''),
    statsChecked: z.boolean().optional().default(false),
}).refine((d) => d.status !== 'rejected' || d.note, { message: 'Give a reason', path: ['note'] });
const requestStatusSchema = z.object({ status: z.enum(['new', 'contacted', 'closed']) });

module.exports = {
    priceSchema, REQUIRED_FIGURES, bulkListingSchema, bulkApproveSchema,
    platformRequestSchema, platformDecisionSchema, checkoutSchema, verifySchema, problemSchema, payoutAccountSchema, CURRENCIES, CATEGORIES, MAX_PROOF_BYTES, proofSchema, platformOf, sellerSchema, listingSchema, listingStatusSchema, requestSchema,
    sellerReviewSchema, listingReviewSchema, requestStatusSchema,
};
