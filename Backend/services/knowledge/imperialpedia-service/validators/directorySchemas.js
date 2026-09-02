'use strict';

const { z } = require('zod');

// Public input validation for the directory module. Everything reaching a controller is
// parsed here first — no raw req.query/req.body reaches a query builder.

const uuid = z.string().uuid();
const slugParam = z.string().min(1).max(280).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Invalid slug');

// Bounded pagination: perPage is capped so a crafted ?perPage=1000000 cannot be used to pull
// the whole table or exhaust memory.
const paginationSchema = z.object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    perPage: z.coerce.number().int().min(1).max(100).default(20),
});

const listBusinessesQuerySchema = paginationSchema.extend({
    country_id: uuid.optional(),
    region_id: uuid.optional(),
    city_id: uuid.optional(),
    locality_id: uuid.optional(),
    category_id: uuid.optional(),
});

const searchQuerySchema = paginationSchema.extend({
    // Bounded length so a huge string can never reach ILIKE.
    q: z.string().min(1).max(200),
    country_id: uuid.optional(),
    region_id: uuid.optional(),
    city_id: uuid.optional(),
    category_id: uuid.optional(),
});

const pathParamsSchema = z.object({
    country: slugParam.optional(),
    region: slugParam.optional(),
    city: slugParam.optional(),
    category: slugParam.optional(),
    business: slugParam.optional(),
});

// Only http/https — rejects javascript:/data: so a stored URL can never become XSS.
const httpUrl = z.string().max(2048).refine(
    (u) => /^https?:\/\//i.test(u),
    'Only http/https URLs are allowed'
);

const businessBaseSchema = z.object({
    name: z.string().min(1).max(255),
    legal_name: z.string().max(255).optional().nullable(),
    description: z.string().max(20000).optional().nullable(),
    short_description: z.string().max(320).optional().nullable(),
    website: httpUrl.optional().nullable(),
    email: z.string().email().max(320).optional().nullable(),
    phone: z.string().max(40).optional().nullable(),
    address_line_1: z.string().max(255).optional().nullable(),
    address_line_2: z.string().max(255).optional().nullable(),
    postal_code: z.string().max(24).optional().nullable(),
    country_id: uuid,
    region_id: uuid.optional().nullable(),
    city_id: uuid.optional().nullable(),
    locality_id: uuid.optional().nullable(),
    latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
    longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
    category_ids: z.array(uuid).max(20).optional(),
    source_type: z.string().max(40).optional().nullable(),
    source_reference: z.string().max(255).optional().nullable(),
});

const createBusinessSchema = businessBaseSchema;

// PATCH semantics: every field optional, plus the explicit opt-in required to rewrite a
// published slug (a rename always leaves a 301 behind).
const updateBusinessSchema = businessBaseSchema.partial().extend({
    regenerate_slug: z.boolean().optional(),
});

const setStatusSchema = z.object({
    status: z.enum(['draft', 'active', 'inactive', 'closed', 'duplicate']),
});

const createCategorySchema = z.object({
    name: z.string().min(1).max(160),
    parent_id: uuid.optional().nullable(),
    description: z.string().max(5000).optional().nullable(),
    icon: z.string().max(80).optional().nullable(),
    sort_order: z.coerce.number().int().min(0).max(100000).default(0),
});

const createCountrySchema = z.object({
    name: z.string().min(1).max(120),
    official_name: z.string().max(200).optional().nullable(),
    iso2: z.string().length(2).regex(/^[A-Za-z]{2}$/),
    iso3: z.string().length(3).regex(/^[A-Za-z]{3}$/),
    numeric_code: z.string().length(3).optional().nullable(),
    phone_code: z.string().max(8).optional().nullable(),
    currency_code: z.string().length(3).optional().nullable(),
    currency_name: z.string().max(80).optional().nullable(),
    default_locale: z.string().max(12).optional().nullable(),
});

const createRegionSchema = z.object({
    country_id: uuid,
    name: z.string().min(1).max(160),
    type: z.string().max(40).optional().nullable(),
    code: z.string().max(12).optional().nullable(),
});

const createCitySchema = z.object({
    country_id: uuid,
    region_id: uuid.optional().nullable(),
    name: z.string().min(1).max(160),
    latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
    longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
    population: z.coerce.number().int().min(0).optional().nullable(),
    timezone: z.string().max(64).optional().nullable(),
});


// --- import pipeline ------------------------------------------------------------------

// Column mapping is provider-specific configuration, so the VALUES are free-form strings —
// but the keys are constrained to our internal field names so a typo becomes a 400 rather
// than a silently unmapped column.
const INTERNAL_FIELDS = [
    'name', 'legalName', 'countryName', 'countryCode', 'regionName', 'regionCode',
    'cityName', 'localityName', 'addressLine1', 'addressLine2', 'postalCode',
    'phone', 'email', 'website', 'latitude', 'longitude',
    'description', 'shortDescription', 'categories', 'sourceReference',
];
const columnMappingSchema = z
    .record(z.enum(INTERNAL_FIELDS), z.union([z.string().min(1).max(120), z.array(z.string().min(1).max(120)).max(10)]))
    .optional();

const createImportSchema = z.object({
    provider: z.string().min(1).max(80),
    // Optional: defaults to the provider's configured adapter/source type.
    format: z.enum(['csv', 'ndjson', 'json', 'api']).optional(),
    // Relative to DIRECTORY_IMPORT_SOURCE_DIR. Absolute paths and traversal are rejected
    // again server-side by importSourceService.resolveSourcePath — this is defence in depth,
    // not the only check.
    path: z.string().min(1).max(512).refine((p) => !p.includes('\0'), 'Invalid path'),
    // Re-submitting the same key resumes the existing batch instead of duplicating it.
    idempotencyKey: z.string().min(8).max(120).optional(),
    delimiter: z.string().length(1).optional(),
    quote: z.string().length(1).optional(),
    hasHeader: z.boolean().optional(),
    columnMapping: columnMappingSchema,
    // Batch scoping: any combination of country / region / city / category.
    // scopeCityId without scopeCountryId is rejected below.
    scopeCountryId: uuid.optional(),
    scopeRegionId: uuid.optional(),
    scopeCityId: uuid.optional(),
    scopeCategoryId: uuid.optional(),
    // Declares this file to be the provider's full authoritative dataset. Only honoured for a
    // provider whose update_strategy is 'snapshot'.
    isSnapshot: z.boolean().optional(),
}).refine((v) => !v.scopeCityId || Boolean(v.scopeCountryId), {
    message: 'scopeCountryId is required when scopeCityId is given',
    path: ['scopeCountryId'],
});

const listImportsQuerySchema = paginationSchema.extend({
    status: z.enum(['pending', 'queued', 'processing', 'cancelling', 'cancelled',
        'completed', 'completed_with_errors', 'failed']).optional(),
    provider: z.string().max(80).optional(),
});

const listReviewsQuerySchema = paginationSchema.extend({
    status: z.enum(['pending', 'approved', 'rejected', 'ignored']).default('pending'),
});

// An approval may accept the suggested candidate as-is, or substitute a different city.
const approveReviewSchema = z.object({
    cityId: uuid.optional(),
    regionId: uuid.optional(),
    countryId: uuid.optional(),
});

const rejectReviewSchema = z.object({
    reason: z.string().max(255).optional(),
});

const mapCategorySchema = z.object({
    categoryId: uuid,
});


// --- provider registry -----------------------------------------------------------------

const providerKeySchema = z.string().min(2).max(80).regex(/^[a-z0-9][a-z0-9_-]*$/,
    'Provider key must be lowercase alphanumeric with _ or -');

// Licence permissions are all optional and default to FALSE at the database level. They are
// only ever set by an explicit admin action — the system never infers a licence.
const licenceSchema = z.object({
    canImport: z.boolean().optional(),
    canStore: z.boolean().optional(),
    canDisplay: z.boolean().optional(),
    canPublicServe: z.boolean().optional(),
    canIndex: z.boolean().optional(),
    attributionRequired: z.boolean().optional(),
    attributionText: z.string().max(500).optional().nullable(),
    licenseName: z.string().max(160).optional().nullable(),
    licenseUrl: httpUrl.optional().nullable(),
    licenseVersion: z.string().max(40).optional().nullable(),
    notes: z.string().max(5000).optional().nullable(),
});

const createProviderSchema = z.object({
    providerKey: providerKeySchema,
    name: z.string().min(1).max(160),
    sourceType: z.enum(['csv', 'ndjson', 'json', 'api']),
    adapter: z.enum(['csv', 'ndjson', 'json', 'api']).optional(),
    enabled: z.boolean().optional(),
    priority: z.coerce.number().int().min(0).max(1000).optional(),
    identityField: z.string().min(1).max(120).optional(),
    updateStrategy: z.enum(['incremental', 'snapshot']).optional(),
    fieldMapping: columnMappingSchema,
    categoryMapping: z.record(z.string().max(255), z.string().max(255)).optional(),
    locationRules: z.record(z.string().max(64), z.unknown()).optional(),
    adapterOptions: z.record(z.string().max(64), z.unknown()).optional(),
    license: licenceSchema.optional(),
});

const updateProviderSchema = createProviderSchema.partial().omit({ providerKey: true });

const setProviderEnabledSchema = z.object({ enabled: z.boolean() });

// Recording a licence is a deliberate, attributable act: the admin must state the licence
// name and confirm they verified it, which is what license_verified_at/by capture.
const verifyLicenseSchema = licenceSchema.extend({
    licenseName: z.string().min(1).max(160),
    confirmVerified: z.literal(true),
});


// --- ownership claims -------------------------------------------------------------------

// The claimant supplies a business, a method and (optionally) a non-sensitive reference.
// Note what is NOT accepted: no status, no reviewer, no user id. Status is server-set to
// 'pending' and the claimant is taken from the token, so neither can be supplied by a caller.
const submitClaimSchema = z.object({
    businessId: uuid,
    verificationMethod: z.enum(['email_domain', 'phone_code', 'document_review', 'provider_assisted', 'manual_review']),
    // A masked address, a domain, a ticket id — never the evidence itself.
    verificationReference: z.string().max(255).optional().nullable(),
    note: z.string().max(2000).optional().nullable(),
});

// Accepts either field name: `code` is what a human types off an email or a text message,
// `token` is the longer random form used by non-numeric challenges. Bounded at both ends —
// the lower bound keeps an empty submission out of the constant-time comparison, the upper
// bound keeps a huge string from ever being hashed.
const completeVerificationSchema = z.object({
    code: z.string().min(4).max(200).optional(),
    token: z.string().min(4).max(200).optional(),
}).refine((v) => Boolean(v.code || v.token), {
    message: 'A verification code is required',
    path: ['code'],
});

// A rejection must explain itself: an unexplained rejection cannot be appealed or audited.
const rejectClaimSchema = z.object({
    reason: z.string().min(3).max(500),
});

const approveClaimSchema = z.object({
    note: z.string().max(2000).optional().nullable(),
});

const revokeClaimSchema = z.object({
    reason: z.string().max(500).optional().nullable(),
});

const listClaimsQuerySchema = paginationSchema.extend({
    status: z.enum(['pending', 'approved', 'rejected', 'cancelled', 'revoked']).optional(),
    business_id: uuid.optional(),
});

// Owner-editable fields ONLY. This mirrors ownerEditService.OWNER_EDITABLE_FIELDS and is the
// first of two gates — the service re-checks against its own allow-list, so a field added
// here by mistake still cannot be written. `.strict()` makes an unknown key a 400 rather than
// being silently dropped, which is what turns a mass-assignment attempt into a visible error.
const ownerEditSchema = z.object({
    name: z.string().min(1).max(255).optional(),
    legal_name: z.string().max(255).optional().nullable(),
    description: z.string().max(20000).optional().nullable(),
    short_description: z.string().max(320).optional().nullable(),
    website: httpUrl.optional().nullable(),
    email: z.string().email().max(320).optional().nullable(),
    phone: z.string().max(40).optional().nullable(),
    address_line_1: z.string().max(255).optional().nullable(),
    address_line_2: z.string().max(255).optional().nullable(),
    postal_code: z.string().max(24).optional().nullable(),
    // Presentation, not a canonical field. Shape checked here; READABILITY is checked by
    // accentService, which rejects a colour that would fail contrast on the page.
    owner_accent_color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a 6-digit hex colour')
        .optional().nullable(),
}).strict();

module.exports = {
    submitClaimSchema,
    completeVerificationSchema,
    rejectClaimSchema,
    approveClaimSchema,
    revokeClaimSchema,
    listClaimsQuerySchema,
    ownerEditSchema,
    paginationSchema,
    createProviderSchema,
    updateProviderSchema,
    setProviderEnabledSchema,
    verifyLicenseSchema,
    providerKeySchema,
    createImportSchema,
    listImportsQuerySchema,
    listReviewsQuerySchema,
    approveReviewSchema,
    rejectReviewSchema,
    mapCategorySchema,
    INTERNAL_FIELDS,
    listBusinessesQuerySchema,
    searchQuerySchema,
    pathParamsSchema,
    createBusinessSchema,
    updateBusinessSchema,
    setStatusSchema,
    createCategorySchema,
    createCountrySchema,
    createRegionSchema,
    createCitySchema,
};
