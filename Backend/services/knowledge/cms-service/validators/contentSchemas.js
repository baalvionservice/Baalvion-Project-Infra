'use strict';
const { z } = require('zod');
const { withoutDefault } = require('./withoutDefaults');

const contentTypeEnum = z.enum(['page', 'post', 'article', 'product', 'event', 'job_listing', 'portfolio_item', 'news', 'doc']);
const visibilityEnum = z.enum(['public', 'private', 'password']);
const newsLabelEnum = z.enum(['breaking', 'exclusive', 'live', 'analysis', 'opinion', 'explained', 'bullish', 'bearish']);

const contentBlockSchema = z.object({
    id: z.string(),
    type: z.enum(['paragraph', 'heading', 'image', 'video', 'gallery', 'code', 'quote', 'divider', 'html', 'callout', 'table', 'embed', 'button', 'columns']),
    order: z.number().int().min(0),
    content: z.record(z.string(), z.unknown()),
});

const seoMetadataSchema = z.object({
    title: z.string().max(200).optional(),
    description: z.string().max(500).optional(),
    keywords: z.array(z.string()).optional(),
    ogTitle: z.string().max(200).optional(),
    ogDescription: z.string().max(500).optional(),
    ogImage: z.string().url().optional(),
    canonicalUrl: z.string().url().optional(),
    noIndex: z.boolean().optional(),
    noFollow: z.boolean().optional(),
}).prefault({});

const createContentSchema = z.object({
    categoryId: z.string().guid().optional().nullable(),
    categoryIds: z.array(z.string().guid()).optional(),
    title: z.string().min(1).max(500),
    slug: z.string().min(1).max(500).regex(/^[a-z0-9-]+$/).optional(),
    excerpt: z.string().max(2000).optional().nullable(),
    featuredImage: z.string().url().optional().nullable(),
    galleryImages: z.array(z.string().url()).default([]),
    videoUrl: z.string().url().optional().nullable(),
    readingTimeMinutes: z.number().int().min(1).max(999).optional().nullable(),
    isFeatured: z.boolean().default(false),
    isBreaking: z.boolean().default(false),
    isTrending: z.boolean().default(false),
    isEditorsPick: z.boolean().default(false),
    isPremium: z.boolean().default(false),
    newsLabels: z.array(newsLabelEnum).default([]),
    externalSourceName: z.string().max(200).optional().nullable(),
    externalSourceUrl: z.string().url().optional().nullable(),
    contentType: contentTypeEnum.default('post'),
    contentBlocks: z.array(contentBlockSchema).default([]),
    tagIds: z.array(z.string().guid()).default([]),
    seoMetadata: seoMetadataSchema,
    visibility: visibilityEnum.default('public'),
    scheduledAt: z.string().datetime().optional().nullable(),
    customFields: z.record(z.string(), z.unknown()).default({}),
});

const updateContentSchema = z.object({
    categoryId: z.string().guid().optional().nullable(),
    categoryIds: z.array(z.string().guid()).optional(),
    title: z.string().min(1).max(500).optional(),
    slug: z.string().min(1).max(500).regex(/^[a-z0-9-]+$/).optional(),
    excerpt: z.string().max(2000).optional().nullable(),
    featuredImage: z.string().url().optional().nullable(),
    galleryImages: z.array(z.string().url()).optional(),
    videoUrl: z.string().url().optional().nullable(),
    readingTimeMinutes: z.number().int().min(1).max(999).optional().nullable(),
    isFeatured: z.boolean().optional(),
    isBreaking: z.boolean().optional(),
    isTrending: z.boolean().optional(),
    isEditorsPick: z.boolean().optional(),
    isPremium: z.boolean().optional(),
    newsLabels: z.array(newsLabelEnum).optional(),
    externalSourceName: z.string().max(200).optional().nullable(),
    externalSourceUrl: z.string().url().optional().nullable(),
    contentBlocks: z.array(contentBlockSchema).optional(),
    tagIds: z.array(z.string().guid()).optional(),
    seoMetadata: withoutDefault(seoMetadataSchema).optional(),
    visibility: visibilityEnum.optional(),
    scheduledAt: z.string().datetime().optional().nullable(),
    // Normally set once, automatically, by the "publish" workflow transition
    // (workflowService.js) — stamped with the server's current time and never
    // otherwise editable. This lets an editor backdate/correct an already-
    // published item's date directly (e.g. de-clustering bulk-imported
    // publish dates so they don't all land on the same day), same as any
    // other field on this schema. Only meaningful on already-published
    // content; it doesn't publish a draft on its own.
    publishedAt: z.string().datetime().optional().nullable(),
    customFields: z.record(z.string(), z.unknown()).optional(),
});

const autosaveContentSchema = z.object({
    title: z.string().min(1).max(500).optional(),
    contentBlocks: z.array(contentBlockSchema).optional(),
    excerpt: z.string().max(2000).optional().nullable(),
    seoMetadata: withoutDefault(seoMetadataSchema).optional(),
});

// Raised from 100 -> 1000: bulkUpdate() (contentService.js) applies archive/delete
// via a single set-based `WHERE id IN (...)` query, not a per-id loop, so a request
// this size is still one round-trip to the DB. The admin console chunks requests
// above this size client-side (see content/page.tsx), so 1000 is a per-request cap,
// not a hard ceiling on how many items one bulk action can cover.
const bulkUpdateSchema = z.object({
    ids: z.array(z.string().guid()).min(1).max(1000),
    action: z.enum(['publish', 'archive', 'delete', 'assign_category']),
    categoryId: z.string().guid().optional(),
});

const requestDeletionSchema = z.object({
    note: z.string().max(600).optional(),
});

module.exports = { createContentSchema, updateContentSchema, autosaveContentSchema, bulkUpdateSchema, requestDeletionSchema, newsLabelEnum };
