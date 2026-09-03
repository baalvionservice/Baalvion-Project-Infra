'use strict';

const db = require('../models');
const listingGuides = require('../service/directory/listingGuideService');
const { sendSuccess } = require('../utils/response');
const { AppError } = require('../utils/errors');
const query = require('../service/directory/directoryQueryService');
const indexability = require('../service/directory/indexabilityService');
const businessService = require('../service/directory/businessService');
const categoryService = require('../service/directory/categoryService');
const { createSearchService } = require('../service/directory/searchService');
const providerRegistry = require('../service/directory/providerRegistryService');
const sitemapService = require('../service/directory/sitemapService');
const canonical = require('../service/directory/canonicalService');
const internalLinks = require('../service/directory/internalLinkService');
const relatedContent = require('../service/directory/relatedContentService');
const profileService = require('../service/directory/profileService');
const claimService = require('../service/directory/claimService');
const statsService = require('../service/directory/statsService');
const {
    listBusinessesQuerySchema, searchQuerySchema, pathParamsSchema,
    createBusinessSchema, updateBusinessSchema, setStatusSchema, createCategorySchema,
} = require('../validators/directorySchemas');

// Thin controller: parse → delegate to a service → serialise. No query building here, so the
// same rules apply whether a page, the sitemap generator or an admin tool is the caller.

const ADMIN_ROLES = ['admin', 'owner', 'super_admin', 'system'];
const isAdmin = (req) => (req.auth?.roles || []).some((r) => ADMIN_ROLES.includes(r));

const validate = (schema, data) => {
    const result = schema.safeParse(data);
    if (!result.success) {
        const err = new AppError('VALIDATION_ERROR', 'Validation failed', 400);
        err.details = result.error.flatten();
        throw err;
    }
    return result.data;
};

const requireAdmin = (req) => {
    if (!isAdmin(req)) throw new AppError('FORBIDDEN', 'Admin role required', 403);
};

// Public serialisers. Internal ids are included for API consumers that need to follow
// relations, but no internal-only column (normalised keys, source refs, duplicate pointers)
// is ever exposed.
const serializeLocation = (row) => row && ({ id: row.id, name: row.name, slug: row.slug });

const serializeBusiness = (b, { detailed = false } = {}) => {
    if (!b) return null;
    const base = {
        id: b.id,
        name: b.name,
        slug: b.slug,
        short_description: b.short_description || null,
        status: b.status,
        verification_status: b.verification_status,
        city: serializeLocation(b.city),
        region: serializeLocation(b.region),
        country: serializeLocation(b.country),
        categories: (b.categories || []).map((c) => ({
            id: c.id, name: c.name, slug: c.slug,
            root: c.path ? String(c.path).split('/')[0] : c.slug,
        })),
    };
    if (!detailed) return base;
    return {
        ...base,
        legal_name: b.legal_name || null,
        description: b.description || null,
        website: b.website || null,
        email: b.email || null,
        phone: b.phone || null,
        address_line_1: b.address_line_1 || null,
        address_line_2: b.address_line_2 || null,
        postal_code: b.postal_code || null,
        latitude: b.latitude !== null && b.latitude !== undefined ? Number(b.latitude) : null,
        longitude: b.longitude !== null && b.longitude !== undefined ? Number(b.longitude) : null,
        claimed_at: b.claimed_at,
        verified_at: b.verified_at,
        completeness_score: b.completeness_score,
    };
};

// --- public reads ---------------------------------------------------------------------

exports.getLanding = async (req, res, next) => {
    try {
        const [countries, categories] = await Promise.all([
            query.listCountries(db, { perPage: 100 }),
            categoryService.rootCategories(db),
        ]);
        sendSuccess(req, res, {
            countries: countries.countries.map((c) => ({
                id: c.id, name: c.name, slug: c.slug, iso2: c.iso2, business_count: c.business_count,
            })),
            categories: categories.map((c) => ({
                id: c.id, name: c.name, slug: c.slug, icon: c.icon, business_count: c.business_count,
            })),
            // The directory's own hub page: indexable by definition, since it is the one page
            // whose value does not depend on how many listings sit beneath it.
            seo: indexability.forHub(),
        });
    } catch (err) { next(err); }
};

exports.listCountries = async (req, res, next) => {
    try {
        const { page, perPage } = validate(listBusinessesQuerySchema, req.query);
        const result = await query.listCountries(db, { page, perPage });
        sendSuccess(req, res, {
            countries: result.countries.map((c) => ({
                id: c.id, name: c.name, slug: c.slug, iso2: c.iso2, business_count: c.business_count,
            })),
            meta: result.meta,
        });
    } catch (err) { next(err); }
};

// One handler for every location/category depth. `resolvePath` validates each segment against
// its parent, so a mismatched pair 404s rather than rendering an incoherent page.
exports.resolve = async (req, res, next) => {
    try {
        const params = validate(pathParamsSchema, req.params);
        const { page, perPage } = validate(listBusinessesQuerySchema, req.query);
        // Classified from the RAW query, not the parsed one: the validator strips unknown keys,
        // and unknown keys are precisely what this policy exists to detect.
        const queryPolicy = canonical.classifyQuery(req.query);
        const requestedSegments = [params.country, params.region, params.city, params.category, params.business]
            .filter(Boolean);
        const resolved = await query.resolvePath(db, params);

        if (params.country && !resolved.country) throw new AppError('NOT_FOUND', 'Country not found', 404);
        if (params.region && !resolved.region) throw new AppError('NOT_FOUND', 'Region not found', 404);
        if (params.city && !resolved.city) throw new AppError('NOT_FOUND', 'City not found', 404);
        if (params.category && !resolved.category) throw new AppError('NOT_FOUND', 'Category not found', 404);

        // Business leaf.
        if (params.business) {
            if (!resolved.business) throw new AppError('NOT_FOUND', 'Business not found', 404);
            // A retired slug still owns its URL — tell the caller to 301 instead of rendering.
            if (resolved.redirect) {
                return sendSuccess(req, res, { redirect_to: resolved.redirect }, 200, { redirect: true });
            }
            if (resolved.business.status !== 'active' && !isAdmin(req)) {
                throw new AppError('NOT_FOUND', 'Business not found', 404);
            }
            // Full profile in a fixed number of queries: one for the business and its
            // to-one associations, plus one per detail collection (`separate: true`). That
            // count does not grow with the number of hours, images, services or businesses in
            // the city — see service/directory/profileService.js.
            const full = await profileService.loadForProfile(db, resolved.business.id);

            // Licence gate, before anything is rendered. A business we are permitted to store
            // but not display must not have a public page at all — not a noindex page, no page.
            // `permissionsForBusiness` separates "first-party, no provider involved" from
            // "claims an external source we cannot find a licence for"; only the latter is denied.
            const perms = providerRegistry.permissionsForBusiness(full, full.primaryProvider);
            if (!perms.canDisplay || !perms.canPublicServe) {
                if (!isAdmin(req)) throw new AppError('NOT_FOUND', 'Business not found', 404);
            }

            // ONE canonical URL per business. A business sits in several categories, and the
            // router will happily resolve it under any of them — which would publish the same
            // profile at N URLs. The server decides which one is real and 301s the rest, so the
            // duplicate never exists rather than being papered over with a canonical tag.
            const canonicalSegments = canonical.businessSegments(full);
            if (canonicalSegments && !canonical.matchesCanonical(requestedSegments, canonicalSegments)) {
                return sendSuccess(req, res, {
                    redirect_to: full.slug,
                    redirect_path: canonical.toPath(canonicalSegments),
                    redirect_segments: canonicalSegments,
                }, 200, { redirect: true });
            }

            // An unsettled duplicate pair must not publish two competing pages for one real
            // business. The record stays served; it just waits for the identity decision before
            // it can be indexed. Nothing is merged or deleted here.
            const pendingDuplicate = (await db.DirectoryDuplicateCandidate.count({
                where: { business_id: full.id, status: 'pending' },
            })) > 0;

            // Resolved from the token when one is present, so a signed-in owner sees
            // "manage your listing" instead of "claim this". Anonymous visitors skip the
            // query entirely.
            const viewerClaim = req.auth?.userId
                ? await claimService.activeClaimFor(db, { businessId: full.id, userId: req.auth.userId })
                : null;

            const [related, links] = await Promise.all([
                query.relatedBusinesses(db, full),
                internalLinks.forBusiness(db, full),
            ]);

            const seo = indexability.forBusiness(full, full.primaryProvider ? full.primaryProvider : perms, {
                pendingDuplicate,
                query: queryPolicy,
            });

            return sendSuccess(req, res, {
                type: 'business',
                // The canonical projection, never the provider sources. The frontend renders
                // this; it does not reconstruct a business from anything.
                business: profileService.serializeProfile(full, { permissions: perms, seo, viewerClaim }),
                related: related.map((b) => serializeBusiness(b)),
                breadcrumbs: query.buildBreadcrumbs(canonical.basePath, { ...resolved, business: full }),
                links,
                // Related guides for the business's primary category. Degrades to [] if the
                // article platform is unavailable — a profile must never 500 because of it.
                related_articles: await relatedContent.articlesForCategory(
                    db, canonical.primaryCategoryOf(full)),
                // The same service the sitemap uses, including provider licence, duplicate
                // state and the query-string policy — and carrying the canonical URL with it.
                seo,
                attribution: perms.attributionRequired ? perms.attributionText : null,
            });
        }

        // Listing page (country / region / city / + optional category).
        const scope = {
            countryId: resolved.country ? resolved.country.id : null,
            regionId: resolved.region ? resolved.region.id : null,
            cityId: resolved.city ? resolved.city.id : null,
            category: resolved.category,
        };
        const total = await query.countBusinesses(db, scope);

        // A category combination that resolves to nothing is not a page. This is what stops
        // the directory generating /{country}/{region}/{city}/{category} by accident for every
        // pair of rows that happens to exist.
        if (resolved.category && !indexability.shouldRenderCombination({ businessCount: total })) {
            throw new AppError('NOT_FOUND', 'No businesses for this combination', 404);
        }

        const listing = await query.listBusinesses(db, { ...scope, page, perPage });
        const node = resolved.category || resolved.city || resolved.region || resolved.country;
        const canonicalSegments = canonical.listingSegments(resolved);

        const [links, articles, guide] = await Promise.all([
            internalLinks.forListing(db, resolved),
            // Real matches only. An empty array is the normal, correct outcome — there is no
            // fallback to "recent articles" and no invented relationship.
            resolved.category ? relatedContent.articlesForCategory(db, resolved.category) : [],
            listingGuides.forListing(db, {
                cityId: resolved.city ? resolved.city.id : null,
                categoryId: resolved.category ? resolved.category.id : null,
            }),
        ]);

        sendSuccess(req, res, {
            type: resolved.category ? 'category_listing' : 'location_listing',
            country: serializeLocation(resolved.country),
            region: serializeLocation(resolved.region),
            city: serializeLocation(resolved.city),
            category: resolved.category
                ? { id: resolved.category.id, name: resolved.category.name, slug: resolved.category.slug, description: resolved.category.description }
                : null,
            // Editorial copy for THIS city and THIS category. The category's own description
            // is global — the same sentence on every city — so it can never make a page unique.
            guide: guide ? { intro: guide.intro, stats: guide.stats, source: guide.source } : null,
            businesses: listing.businesses.map((b) => serializeBusiness(b)),
            meta: listing.meta,
            breadcrumbs: query.buildBreadcrumbs(canonical.basePath, resolved),
            links,
            related_articles: articles,
            seo: indexability.forListing({
                businessCount: total,
                isActive: node ? node.is_active !== false : true,
                // A city+category guide is genuine per-page copy. The category's global
                // description is not, and treating it as such let one shared sentence vouch
                // for every city's page at once.
                hasDescription: Boolean(guide && guide.intro),
                page,
                isCategory: Boolean(resolved.category),
                query: queryPolicy,
                // Page 2+ canonicalises to ITSELF, not to page 1: the pages hold different
                // results, and pointing them all at page 1 is a false canonical that hides the
                // deeper results from discovery entirely.
                canonicalUrl: canonical.toUrl(canonicalSegments) + canonical.canonicalQuery(page),
            }),
        });
    } catch (err) { next(err); }
};

exports.search = async (req, res, next) => {
    try {
        const params = validate(searchQuerySchema, req.query);
        const searchService = createSearchService(db);
        const result = await searchService.search(params.q, {
            page: params.page,
            perPage: params.perPage,
            countryId: params.country_id,
            regionId: params.region_id,
            cityId: params.city_id,
            categoryId: params.category_id,
        });
        sendSuccess(req, res, {
            results: result.results.map((b) => serializeBusiness(b)),
            total: result.total,
            page: result.page,
            perPage: result.perPage,
            parsed: result.parsed,
            // Search result pages are never indexable — the result space is unbounded and
            // every page of it duplicates listing pages that already exist. Same service as
            // every other page, so the vocabulary and the robots string cannot drift.
            seo: indexability.forSearch(),
        });
    } catch (err) { next(err); }
};

exports.listCategories = async (req, res, next) => {
    try {
        const roots = await categoryService.rootCategories(db);
        sendSuccess(req, res, {
            categories: roots.map((c) => ({
                id: c.id, name: c.name, slug: c.slug, icon: c.icon,
                description: c.description, business_count: c.business_count,
            })),
        });
    } catch (err) { next(err); }
};

// --- admin writes ---------------------------------------------------------------------

exports.createBusiness = async (req, res, next) => {
    try {
        requireAdmin(req);
        const input = validate(createBusinessSchema, req.body);
        const business = await db.sequelize.transaction((transaction) =>
            businessService.createBusiness(db, input, { transaction }));
        sendSuccess(req, res, serializeBusiness(business, { detailed: true }), 201);
    } catch (err) { next(err); }
};

exports.updateBusiness = async (req, res, next) => {
    try {
        requireAdmin(req);
        const input = validate(updateBusinessSchema, req.body);
        const business = await db.DirectoryBusiness.findByPk(req.params.id);
        if (!business) throw new AppError('NOT_FOUND', 'Business not found', 404);
        await db.sequelize.transaction((transaction) =>
            businessService.updateBusiness(db, business, input, { transaction }));
        sendSuccess(req, res, serializeBusiness(business, { detailed: true }));
    } catch (err) { next(err); }
};

exports.setBusinessStatus = async (req, res, next) => {
    try {
        requireAdmin(req);
        const { status } = validate(setStatusSchema, req.body);
        const business = await db.DirectoryBusiness.findByPk(req.params.id);
        if (!business) throw new AppError('NOT_FOUND', 'Business not found', 404);
        await businessService.setStatus(db, business, status);
        sendSuccess(req, res, { id: business.id, status: business.status });
    } catch (err) { next(err); }
};

exports.createCategory = async (req, res, next) => {
    try {
        requireAdmin(req);
        const input = validate(createCategorySchema, req.body);
        const category = await db.sequelize.transaction((transaction) =>
            categoryService.createCategory(db, {
                name: input.name,
                parentId: input.parent_id || null,
                description: input.description || null,
                icon: input.icon || null,
                sortOrder: input.sort_order,
            }, { transaction }));
        sendSuccess(req, res, {
            id: category.id, name: category.name, slug: category.slug,
            path: category.path, depth: category.depth,
        }, 201);
    } catch (err) { next(err); }
};

exports.listDuplicateCandidates = async (req, res, next) => {
    try {
        requireAdmin(req);
        const { page, perPage } = validate(listBusinessesQuerySchema, req.query);
        const { limit, offset } = query.paginationFor({ page, perPage });
        const { rows, count } = await db.DirectoryDuplicateCandidate.findAndCountAll({
            where: { status: 'pending' },
            limit, offset,
            order: [['confidence', 'DESC']],
        });
        sendSuccess(req, res, { candidates: rows, total: count, page, perPage });
    } catch (err) { next(err); }
};

// --- SEO maintenance ------------------------------------------------------------------

// Recomputes the `business_count` rollups every location-level indexability decision reads,
// and drops the cached sitemap shards.
//
// Imports refresh these for themselves; this endpoint exists for the cases that do not go
// through the importer — a manual data correction, a licence change that alters what counts
// as publicly visible, or a scheduled job calling in. It is a read-heavy aggregate, so it is
// admin-gated rather than public: it must not be reachable as a denial-of-service lever.
exports.recomputeRollups = async (req, res, next) => {
    try {
        requireAdmin(req);
        const changed = await statsService.recomputeAll(db);
        sitemapService.invalidate();
        sendSuccess(req, res, { changed });
    } catch (err) { next(err); }
};

// --- sitemap feeds --------------------------------------------------------------------
// These return path fragments, not absolute URLs: the frontend owns the origin, so the same
// feed serves a subdomain deployment and a path-based one without a backend change.

exports.sitemapIndex = async (req, res, next) => {
    try {
        const { entries, counts } = await sitemapService.buildIndex(db);
        sendSuccess(req, res, { entries, counts, urlsPerSitemap: sitemapService.URLS_PER_SITEMAP });
    } catch (err) { next(err); }
};

exports.sitemapPage = async (req, res, next) => {
    try {
        const { type } = req.params;
        if (!sitemapService.TYPES.includes(type)) {
            throw new AppError('NOT_FOUND', 'Unknown sitemap type', 404);
        }
        const page = Math.max(1, Math.min(Number.parseInt(req.params.page, 10) || 1, 10000));
        const urls = await sitemapService.buildPage(db, type, page);
        sendSuccess(req, res, { type, page, urls });
    } catch (err) { next(err); }
};
