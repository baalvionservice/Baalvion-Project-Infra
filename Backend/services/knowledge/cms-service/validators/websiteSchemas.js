'use strict';
const { z } = require('zod');
const { withoutDefault } = require('./withoutDefaults');

const moduleEnum = z.enum(['blog', 'pages', 'products', 'jobs', 'events', 'portfolio', 'news', 'docs']);
const planEnum = z.enum(['basic', 'pro', 'enterprise']);
const statusEnum = z.enum(['active', 'inactive', 'maintenance', 'archived']);

const websiteConfigSchema = z.object({
    defaultLanguage: z.string().max(10).default('en'),
    timezone: z.string().max(50).default('UTC'),
    dateFormat: z.string().max(50).default('MMM d, yyyy'),
    postsPerPage: z.number().int().min(1).max(100).default(10),
    enableComments: z.boolean().default(false),
    enableAnalytics: z.boolean().default(true),
    seoDefaults: z
        .object({
            titleSuffix: z.string().max(100).optional(),
            defaultMetaDescription: z.string().max(300).optional(),
            defaultOgImage: z.string().max(500).optional(),
        })
        .optional(),
    // Public per-site monetization config. The AdSense publisher ID ships in the
    // page markup and ads.txt, so it is NOT a secret — it lives here in the public
    // website config (exposed via GET /public/:slug), not the encrypted secrets vault.
    ads: z
        .object({
            // Format: "ca-pub-XXXXXXXXXXXXXXXX". Empty string clears it (ads disabled).
            adsensePublisherId: z
                .string()
                .trim()
                .regex(
                    /^ca-pub-\d{10,20}$/,
                    'Must be a Google AdSense publisher ID like "ca-pub-1234567890123456"',
                )
                .or(z.literal(''))
                .optional(),
        })
        .optional(),
}).prefault({});

const brandingSchema = z.object({
    primaryColor: z.string().max(20).optional(),
    logoUrl: z.string().url().optional(),
    faviconUrl: z.string().url().optional(),
}).prefault({});

const createWebsiteSchema = z.object({
    name: z.string().min(1).max(200),
    // Allow domain-style slugs (e.g. ir.baalvion.com) in addition to plain kebab-case.
    slug: z.string().min(1).max(200).regex(/^[a-z0-9.-]+$/, 'Slug must be lowercase alphanumeric with hyphens or dots'),
    domain: z.string().max(255).optional(),
    description: z.string().max(1000).optional(),
    plan: planEnum.default('basic'),
    modules: z.array(moduleEnum).min(1).default(['pages']),
    config: websiteConfigSchema,
    branding: brandingSchema,
});

const updateWebsiteSchema = z.object({
    name: z.string().min(1).max(200).optional(),
    domain: z.string().max(255).optional().nullable(),
    description: z.string().max(1000).optional().nullable(),
    status: statusEnum.optional(),
    plan: planEnum.optional(),
    modules: z.array(moduleEnum).min(1).optional(),
    config: withoutDefault(websiteConfigSchema).optional(),
    branding: withoutDefault(brandingSchema).optional(),
});

const cmsRoleEnum = z.enum(['cms_admin', 'cms_editor', 'cms_publisher', 'cms_compliance', 'cms_reviewer', 'cms_seo_manager', 'cms_author', 'cms_contributor', 'cms_viewer']);


/**
 * Optional end date for a grant. Must be in the FUTURE — accepting a past date would create
 * access that is already dead on arrival, which reads as a silent failure. Bounded at ~2 years
 * so a typo (2999) cannot produce a grant nobody will ever review.
 */
const expiresAtSchema = z
    .string()
    .datetime({ offset: true })
    .refine((v) => {
        const t = Date.parse(v);
        const TWO_YEARS_MS = 2 * 365 * 24 * 60 * 60 * 1000;
        return t > Date.now() && t < Date.now() + TWO_YEARS_MS;
    }, { message: 'expiresAt must be a future date within two years' })
    .optional();

const addMemberSchema = z
    .object({
        userId: z.number().int().positive().optional(),
        email: z.string().email().optional(),
        role: cmsRoleEnum.default('cms_author'),
        // Optional invite-email note. invitationService/mailer already support it
        // end-to-end (see cmsInvitation.personalNote) — this schema just needs to stop
        // stripping the field before it reaches the controller.
        personalNote: z.string().max(600).optional(),
        expiresAt: expiresAtSchema,
    })
    .refine((d) => d.userId != null || (d.email != null && d.email !== ''), {
        message: 'Provide an email (or userId) of the person to invite',
        path: ['email'],
    });

const updateMemberRoleSchema = z.object({
    role: cmsRoleEnum,
});

/**
 * Grant one person access to several websites at once. Same person + same role across the
 * chosen sites — the common case when hiring a writer for two or three publications.
 */
const grantAccessSchema = z
    .object({
        userId: z.number().int().positive().optional(),
        email: z.string().email().optional(),
        role: cmsRoleEnum.default('cms_author'),
        websiteIds: z.array(z.string().guid()).min(1).max(50),
        personalNote: z.string().max(600).optional(),
        expiresAt: expiresAtSchema,
    })
    .refine((d) => d.userId != null || (d.email != null && d.email !== ''), {
        message: 'Provide an email (or userId) of the person to grant access to',
        path: ['email'],
    });

module.exports = { createWebsiteSchema, updateWebsiteSchema, addMemberSchema, updateMemberRoleSchema, grantAccessSchema };
