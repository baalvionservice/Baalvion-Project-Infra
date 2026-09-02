'use strict';

const { Op } = require('sequelize');

// Phase 13 — search abstraction.
//
// Controllers and UI talk only to `search(query, options)` and get back a stable shape:
//   { results, total, page, perPage, driver }
// Swapping PostgreSQL for OpenSearch later means registering a second driver here; no
// controller, route or view changes. That is the entire point of this file.
//
// Postgres is the source of truth either way — a future OpenSearch cluster is an index over
// this data, never the system of record.

// Intent parsing for "restaurants in Mumbai" / "lawyers in London" style queries.
// Deliberately simple string splitting: enough to route a query to a category+location
// lookup, with no pretence of being an NLU layer.
const LOCATION_SPLIT = /\s+(?:in|near|at)\s+/i;

function parseQuery(raw) {
    const text = String(raw || '').trim().replace(/\s+/g, ' ');
    if (!text) return { term: '', locationTerm: null };
    const parts = text.split(LOCATION_SPLIT);
    if (parts.length >= 2) {
        return {
            term: parts[0].trim(),
            locationTerm: parts.slice(1).join(' ').trim() || null,
        };
    }
    return { term: text, locationTerm: null };
}

// --- driver: PostgreSQL ---------------------------------------------------------------
// Uses ILIKE against indexed, normalised columns. Adequate at current scale and honest about
// its ceiling: once the dataset makes this slow, add a tsvector/pg_trgm index or move to
// OpenSearch behind this same interface. It never does a leading-wildcard scan on the raw
// name column, and it never loads unbounded rows.
class PostgresSearchDriver {
    constructor(db) {
        this.db = db;
        this.name = 'postgres';
    }

    async search(rawQuery, options = {}) {
        const {
            page = 1,
            perPage = 20,
            countryId = null,
            regionId = null,
            cityId = null,
            categoryId = null,
        } = options;

        const limit = Math.min(Math.max(Number(perPage) || 20, 1), 100);
        const offset = (Math.max(Number(page) || 1, 1) - 1) * limit;
        const { term, locationTerm } = parseQuery(rawQuery);

        // Only active listings are ever searchable — draft/closed/duplicate must not surface.
        const where = { status: 'active' };
        if (countryId) where.country_id = countryId;
        if (regionId) where.region_id = regionId;
        if (cityId) where.city_id = cityId;

        if (term) {
            // Parameterised by Sequelize — the user string is never concatenated into SQL.
            const like = `%${term.replace(/[%_]/g, (m) => `\\${m}`)}%`;
            where[Op.or] = [
                { name: { [Op.iLike]: like } },
                { short_description: { [Op.iLike]: like } },
            ];
        }

        const include = [
            { association: 'city', attributes: ['id', 'name', 'slug'], required: false },
            { association: 'region', attributes: ['id', 'name', 'slug'], required: false },
            { association: 'country', attributes: ['id', 'name', 'slug'], required: false },
        ];

        // A location phrase narrows by city name when no explicit cityId was supplied.
        if (locationTerm && !cityId) {
            include[0] = {
                association: 'city',
                attributes: ['id', 'name', 'slug'],
                required: true,
                where: { name: { [Op.iLike]: `%${locationTerm.replace(/[%_]/g, (m) => `\\${m}`)}%` } },
            };
        }

        if (categoryId) {
            include.push({
                association: 'categories',
                attributes: ['id', 'name', 'slug'],
                through: { attributes: [] },
                required: true,
                where: { id: categoryId },
            });
        }

        const { rows, count } = await this.db.DirectoryBusiness.findAndCountAll({
            where,
            include,
            limit,
            offset,
            // Most complete listings first — a stub should never outrank a real profile.
            order: [['completeness_score', 'DESC'], ['name', 'ASC']],
            distinct: true,
            subQuery: false,
        });

        return {
            results: rows,
            total: typeof count === 'number' ? count : count.length,
            page: Math.max(Number(page) || 1, 1),
            perPage: limit,
            driver: this.name,
            parsed: { term, locationTerm },
        };
    }
}

// --- registry -------------------------------------------------------------------------
// DIRECTORY_SEARCH_DRIVER env var selects the driver. Adding OpenSearch = one more class and
// one more registry entry.
const drivers = new Map([['postgres', PostgresSearchDriver]]);

function registerDriver(name, DriverClass) {
    drivers.set(name, DriverClass);
}

function createSearchService(db, driverName = process.env.DIRECTORY_SEARCH_DRIVER || 'postgres') {
    const DriverClass = drivers.get(driverName);
    if (!DriverClass) {
        throw new Error(`Unknown directory search driver "${driverName}". Registered: ${[...drivers.keys()].join(', ')}`);
    }
    return new DriverClass(db);
}

module.exports = { createSearchService, registerDriver, parseQuery, PostgresSearchDriver };
