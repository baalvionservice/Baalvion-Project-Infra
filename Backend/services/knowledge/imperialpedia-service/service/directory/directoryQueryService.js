'use strict';

const { Op } = require('sequelize');
const categoryService = require('./categoryService');
const indexability = require('./indexabilityService');
const { resolveBusinessSlug } = require('./slugService');

// Read side of the directory: resolve a URL chain to entities, and page through listings.
//
// Two hard rules, both about scale:
//   * Never `findAll` without a limit on a public path. Every listing here is paginated.
//   * Never COUNT(*) a 100M-row table to render a page — listings read the maintained
//     `business_count` rollups, and only paginated result sets are counted exactly.

const DEFAULT_PER_PAGE = 20;
const MAX_PER_PAGE = 100;

function paginationFor({ page = 1, perPage = DEFAULT_PER_PAGE } = {}) {
    const safePerPage = Math.min(Math.max(Number(perPage) || DEFAULT_PER_PAGE, 1), MAX_PER_PAGE);
    const safePage = Math.max(Number(page) || 1, 1);
    return { limit: safePerPage, offset: (safePage - 1) * safePerPage, page: safePage, perPage: safePerPage };
}

function meta({ page, perPage, total }) {
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    return {
        page,
        perPage,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
    };
}

// Resolve /directory/{country}/{region}/{city}/{category}/{business} step by step.
// Each segment is validated against its parent, so a mismatched-but-existing pair
// (e.g. a real city under the wrong region) 404s instead of rendering a nonsense page.
async function resolvePath(db, { country, region, city, category, business } = {}) {
    const out = { country: null, region: null, city: null, category: null, business: null, redirect: null };
    if (!country) return out;

    out.country = await db.DirectoryCountry.scope('active').findOne({ where: { slug: country } });
    if (!out.country) return out;

    if (region) {
        out.region = await db.DirectoryRegion.scope('active').findOne({
            where: { slug: region, country_id: out.country.id },
        });
        if (!out.region) return out;
    }

    if (city) {
        const where = { slug: city, country_id: out.country.id };
        if (out.region) where.region_id = out.region.id;
        out.city = await db.DirectoryCity.scope('active').findOne({ where });
        if (!out.city) return out;
    }

    if (category) {
        out.category = await db.DirectoryCategory.scope('active').findOne({ where: { slug: category } });
        if (!out.category) return out;
    }

    if (business) {
        const resolved = await resolveBusinessSlug(db, {
            cityId: out.city ? out.city.id : null,
            slug: business,
        });
        out.business = resolved.business;
        // Signals the controller to 301 rather than render — a retired slug keeps its value.
        if (resolved.redirect) out.redirect = resolved.business ? resolved.business.slug : null;
    }

    return out;
}

// Businesses for any combination of location + category, paginated.
async function listBusinesses(db, { countryId = null, regionId = null, cityId = null, localityId = null, category = null, page = 1, perPage = DEFAULT_PER_PAGE } = {}) {
    const { limit, offset, page: safePage, perPage: safePerPage } = paginationFor({ page, perPage });

    const where = { status: 'active' };
    if (countryId) where.country_id = countryId;
    if (regionId) where.region_id = regionId;
    if (cityId) where.city_id = cityId;
    if (localityId) where.locality_id = localityId;

    const include = [
        { association: 'city', attributes: ['id', 'name', 'slug'], required: false },
        { association: 'region', attributes: ['id', 'name', 'slug'], required: false },
        { association: 'country', attributes: ['id', 'name', 'slug'], required: false },
        { association: 'categories', attributes: ['id', 'name', 'slug', 'path'], through: { attributes: ['is_primary'] }, required: false },
    ];

    if (category) {
        // Include the whole subtree: "Restaurants" must also list Indian/Italian children.
        const ids = await categoryService.subtreeIds(db, category);
        include.push({
            association: 'categories',
            attributes: [],
            through: { attributes: [] },
            required: true,
            where: { id: { [Op.in]: ids } },
        });
    }

    const { rows, count } = await db.DirectoryBusiness.findAndCountAll({
        where,
        include,
        limit,
        offset,
        order: [['completeness_score', 'DESC'], ['name', 'ASC']],
        distinct: true,
        subQuery: false,
    });

    const total = typeof count === 'number' ? count : count.length;
    return { businesses: rows, meta: meta({ page: safePage, perPage: safePerPage, total }) };
}

// Cheap existence/size check used by indexability and 404 decisions, without fetching rows.
async function countBusinesses(db, { countryId = null, regionId = null, cityId = null, localityId = null, category = null } = {}) {
    const where = { status: 'active' };
    if (countryId) where.country_id = countryId;
    if (regionId) where.region_id = regionId;
    if (cityId) where.city_id = cityId;
    if (localityId) where.locality_id = localityId;

    if (!category) return db.DirectoryBusiness.count({ where });

    const ids = await categoryService.subtreeIds(db, category);
    return db.DirectoryBusiness.count({
        where,
        include: [{
            association: 'categories',
            attributes: [],
            through: { attributes: [] },
            required: true,
            where: { id: { [Op.in]: ids } },
        }],
        distinct: true,
    });
}

async function listCountries(db, { page = 1, perPage = MAX_PER_PAGE } = {}) {
    const { limit, offset, page: safePage, perPage: safePerPage } = paginationFor({ page, perPage });
    const { rows, count } = await db.DirectoryCountry.scope('active').findAndCountAll({
        limit, offset, order: [['name', 'ASC']],
    });
    return { countries: rows, meta: meta({ page: safePage, perPage: safePerPage, total: count }) };
}

async function listRegions(db, countryId, { page = 1, perPage = MAX_PER_PAGE } = {}) {
    const { limit, offset, page: safePage, perPage: safePerPage } = paginationFor({ page, perPage });
    const { rows, count } = await db.DirectoryRegion.scope('active').findAndCountAll({
        where: { country_id: countryId }, limit, offset, order: [['name', 'ASC']],
    });
    return { regions: rows, meta: meta({ page: safePage, perPage: safePerPage, total: count }) };
}

async function listCities(db, { countryId = null, regionId = null, page = 1, perPage = MAX_PER_PAGE } = {}) {
    const { limit, offset, page: safePage, perPage: safePerPage } = paginationFor({ page, perPage });
    const where = {};
    if (countryId) where.country_id = countryId;
    if (regionId) where.region_id = regionId;
    const { rows, count } = await db.DirectoryCity.scope('active').findAndCountAll({
        where, limit, offset, order: [['business_count', 'DESC'], ['name', 'ASC']],
    });
    return { cities: rows, meta: meta({ page: safePage, perPage: safePerPage, total: count }) };
}

// Same city + shares a category. Used by the "Related businesses" block on a profile.
async function relatedBusinesses(db, business, { limit = 6 } = {}) {
    if (!business) return [];
    const categoryIds = (business.categories || []).map((c) => c.id);
    const where = { status: 'active', id: { [Op.ne]: business.id } };
    if (business.city_id) where.city_id = business.city_id;

    const include = categoryIds.length
        ? [{
            association: 'categories',
            attributes: [],
            through: { attributes: [] },
            required: true,
            where: { id: { [Op.in]: categoryIds } },
        }]
        : [];

    return db.DirectoryBusiness.findAll({
        where,
        include,
        limit: Math.min(limit, 24),
        order: [['completeness_score', 'DESC']],
        subQuery: false,
    });
}

// Breadcrumb trail for any resolved path. Pure data — the view decides how to render it.
function buildBreadcrumbs(basePath, { country, region, city, category, business } = {}) {
    const crumbs = [{ name: 'Directory', url: basePath }];
    if (country) crumbs.push({ name: country.name, url: `${basePath}/${country.slug}` });
    if (country && region) crumbs.push({ name: region.name, url: `${basePath}/${country.slug}/${region.slug}` });
    if (country && city) {
        const seg = region ? `${country.slug}/${region.slug}` : country.slug;
        crumbs.push({ name: city.name, url: `${basePath}/${seg}/${city.slug}` });
    }
    if (category) {
        const parts = [country && country.slug, region && region.slug, city && city.slug, category.slug].filter(Boolean);
        crumbs.push({ name: category.name, url: `${basePath}/${parts.join('/')}` });
    }
    if (business) {
        const parts = [country && country.slug, region && region.slug, city && city.slug, category && category.slug, business.slug].filter(Boolean);
        crumbs.push({ name: business.name, url: `${basePath}/${parts.join('/')}` });
    }
    return crumbs;
}

module.exports = {
    DEFAULT_PER_PAGE,
    MAX_PER_PAGE,
    paginationFor,
    resolvePath,
    listBusinesses,
    countBusinesses,
    listCountries,
    listRegions,
    listCities,
    relatedBusinesses,
    buildBreadcrumbs,
    indexability,
};
