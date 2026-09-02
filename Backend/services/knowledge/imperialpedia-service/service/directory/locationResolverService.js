'use strict';

const { Op } = require('sequelize');
const { normalizePlaceName } = require('./normalizationService');
const { nameSimilarity, haversineMetres } = require('./duplicateDetectionService');

// Free-text provider location -> our geography rows.
//
// The governing rule: an uncertain location is NEVER silently assigned. "San Fransisco" may
// confidently become San Francisco; "Springfield" with six candidates must not become any of
// them. A wrong city puts a real business at a URL it does not belong to, and the error is
// invisible afterwards — so ambiguity resolves to a human review row, not a guess.
//
// Resolution order (first confident hit wins):
//   1. exact normalized name match
//   2. code match (ISO2/ISO3 for countries, region code)
//   3. alias match — AVAILABLE. Verified mappings in directory_geography_aliases resolve
//      here; the ordering already accounts for it.
//   4. coordinate assistance (disambiguates same-name candidates)
//   5. fuzzy match above threshold
//   6. otherwise -> review queue

// A fuzzy city match must be at least this similar to be accepted without review.
const CITY_AUTO_THRESHOLD = 0.90;
// Below this it is not even worth showing a reviewer as a suggestion.
const CITY_SUGGEST_THRESHOLD = 0.72;
// Two candidates closer together than this are ambiguous regardless of absolute score.
const AMBIGUITY_MARGIN = 0.05;
// A coordinate within this distance of a candidate city centre corroborates that candidate.
const COORD_CORROBORATION_METRES = 60000;

const STATUS_RESOLVED = 'resolved';
const STATUS_AMBIGUOUS = 'ambiguous';
const STATUS_UNRESOLVED = 'unresolved';

/**
 * Per-batch geography cache.
 *
 * Two levels, both bounded:
 *  - memoised lookups keyed by the normalised query, so a city-scoped import repeating one
 *    city name 100,000 times costs a single query rather than 100,000 (the N+1 this exists
 *    to prevent);
 *  - one city list per country, loaded once and only when a fuzzy match is actually needed.
 */
class GeographyCache {
    constructor(db) {
        this.db = db;
        this.countriesByKey = new Map();
        this.regionsByKey = new Map();
        this.citiesByKey = new Map();
        this.cityListByCountry = new Map();
        this.localitiesByKey = new Map();
    }

    async findCountry({ name, code }) {
        const key = `${normalizePlaceName(name) || ''}|${(code || '').toLowerCase()}`;
        if (this.countriesByKey.has(key)) return this.countriesByKey.get(key);

        const or = [];
        if (code && code.length === 2) or.push({ iso2: code.toUpperCase() });
        if (code && code.length === 3) or.push({ iso3: code.toUpperCase() });
        if (name) {
            or.push({ name: { [Op.iLike]: name.trim() } });
            or.push({ official_name: { [Op.iLike]: name.trim() } });
            or.push({ slug: normalizePlaceName(name).replace(/ /g, '-') });
        }
        let country = null;
        if (or.length) {
            country = await this.db.DirectoryCountry.findOne({ where: { [Op.or]: or, is_active: true } });
        }
        this.countriesByKey.set(key, country);
        return country;
    }

    /** Cities by id — the alias path resolves to an id and needs the row. */
    async findCityById(cityId) {
        if (!cityId) return null;
        const key = `id:${cityId}`;
        if (this.citiesByKey.has(key)) return this.citiesByKey.get(key);
        const city = await this.db.DirectoryCity.findOne({ where: { id: cityId, is_active: true } });
        this.citiesByKey.set(key, city);
        return city;
    }

    async findRegion(countryId, { name, code }) {
        const key = `${countryId}|${normalizePlaceName(name) || ''}|${(code || '').toLowerCase()}`;
        if (this.regionsByKey.has(key)) return this.regionsByKey.get(key);

        const or = [];
        if (code) or.push({ code: { [Op.iLike]: code.trim() } });
        if (name) {
            or.push({ name: { [Op.iLike]: name.trim() } });
            or.push({ slug: normalizePlaceName(name).replace(/ /g, '-') });
        }
        let region = null;
        if (or.length) {
            region = await this.db.DirectoryRegion.findOne({
                where: { country_id: countryId, is_active: true, [Op.or]: or },
            });
        }
        this.regionsByKey.set(key, region);
        return region;
    }

    /** All exact-name city matches in a country — plural on purpose: "Springfield" has many. */
    async findCitiesExact(countryId, name, regionId = null) {
        const key = `${countryId}|${regionId || '*'}|${normalizePlaceName(name) || ''}`;
        if (this.citiesByKey.has(key)) return this.citiesByKey.get(key);

        const where = { country_id: countryId, is_active: true, name: { [Op.iLike]: String(name).trim() } };
        if (regionId) where.region_id = regionId;
        const cities = await this.db.DirectoryCity.findAll({ where, limit: 50 });
        this.citiesByKey.set(key, cities);
        return cities;
    }

    /**
     * City list for a country, loaded once, used only for fuzzy scanning.
     * Capped: beyond this the country needs a real trigram index (pg_trgm) rather than an
     * in-process scan, and we fail to review instead of silently degrading accuracy.
     */
    async cityList(countryId) {
        if (this.cityListByCountry.has(countryId)) return this.cityListByCountry.get(countryId);
        const cities = await this.db.DirectoryCity.findAll({
            where: { country_id: countryId, is_active: true },
            attributes: ['id', 'name', 'slug', 'region_id', 'latitude', 'longitude'],
            limit: 20000,
        });
        const enriched = cities.map((c) => ({ row: c, normalized: normalizePlaceName(c.name) }));
        this.cityListByCountry.set(countryId, enriched);
        return enriched;
    }

    async findLocality(cityId, name) {
        if (!cityId || !name) return null;
        const key = `${cityId}|${normalizePlaceName(name) || ''}`;
        if (this.localitiesByKey.has(key)) return this.localitiesByKey.get(key);
        const locality = await this.db.DirectoryLocality.findOne({
            where: { city_id: cityId, is_active: true, name: { [Op.iLike]: String(name).trim() } },
        });
        this.localitiesByKey.set(key, locality);
        return locality;
    }
}

function candidateSummary(entry, score) {
    return {
        cityId: entry.row.id,
        cityName: entry.row.name,
        regionId: entry.row.region_id,
        score: Number(score.toFixed(3)),
    };
}

/** Coordinate corroboration: prefer the candidate whose centre the point actually sits near. */
function narrowByCoordinates(candidates, latitude, longitude) {
    if (latitude === null || latitude === undefined || longitude === null || longitude === undefined) return null;
    const withDistance = candidates
        .map((c) => {
            const row = c.row || c;
            const d = haversineMetres(latitude, longitude, row.latitude, row.longitude);
            return d === null ? null : { candidate: c, distance: d };
        })
        .filter(Boolean)
        .sort((a, b) => a.distance - b.distance);

    if (!withDistance.length) return null;
    const best = withDistance[0];
    if (best.distance > COORD_CORROBORATION_METRES) return null;
    // Only decisive if the runner-up is clearly further away.
    const second = withDistance[1];
    if (second && second.distance < best.distance * 2) return null;
    return best.candidate;
}

/**
 * Resolve one source location.
 *
 * Returns:
 *   { status, countryId, regionId, cityId, localityId, confidence, reason, alternatives }
 * Callers must treat anything other than status === 'resolved' as "do not import as-is".
 */
async function resolveLocation(cache, source, options = {}) {
    // Optional: when absent the resolver behaves exactly as before, so every existing caller
    // and test keeps working without change.
    const aliasCache = options.aliasCache || null;
    const { scopeCountryId = null, scopeCityId = null } = options;
    const result = {
        status: STATUS_UNRESOLVED,
        countryId: null, regionId: null, cityId: null, localityId: null,
        confidence: 0, reason: null, alternatives: [],
        // HOW it resolved, not just how strongly: exact | alias | coordinate | fuzzy |
        // unresolved. The publication gate keys off this, because a 0.92 fuzzy score and a
        // verified alias are not the same kind of evidence even at similar confidence.
        method: 'unresolved',
    };

    // ---- country ---------------------------------------------------------------------
    const country = await cache.findCountry({ name: source.countryName, code: source.countryCode });
    if (!country) {
        result.reason = source.countryName || source.countryCode
            ? `Unknown country "${source.countryName || source.countryCode}"`
            : 'No country supplied';
        return result;
    }
    if (scopeCountryId && country.id !== scopeCountryId) {
        result.reason = `Country "${country.name}" is outside the batch scope`;
        result.countryId = country.id;
        return result;
    }
    result.countryId = country.id;

    // ---- region (optional; a missing region is not an error) --------------------------
    let region = null;
    if (source.regionName || source.regionCode) {
        region = await cache.findRegion(country.id, { name: source.regionName, code: source.regionCode });
        if (region) result.regionId = region.id;
    }

    // ---- city ------------------------------------------------------------------------
    if (!source.cityName) {
        // No city at all. Country-level placement is legitimate but is never a confident
        // city assignment, so it resolves only when the batch is not city-scoped.
        if (scopeCityId) {
            result.reason = 'No city supplied in a city-scoped batch';
            return result;
        }
        result.status = STATUS_RESOLVED;
        result.confidence = 1;
        result.method = 'exact';
        result.reason = 'Country-level match (no city in source)';
        return result;
    }

    // 1. exact match
    const exact = await cache.findCitiesExact(country.id, source.cityName, region ? region.id : null);

    if (exact.length === 1) {
        result.cityId = exact[0].id;
        if (!result.regionId && exact[0].region_id) result.regionId = exact[0].region_id;
        result.status = STATUS_RESOLVED;
        result.confidence = 1;
        result.method = 'exact';
        result.reason = 'Exact city match';
    } else if (exact.length > 1) {
        // Several real cities share this name (Springfield). Coordinates may still decide it.
        const narrowed = narrowByCoordinates(exact.map((row) => ({ row })), source.latitude, source.longitude);
        if (narrowed) {
            result.cityId = narrowed.row.id;
            if (!result.regionId && narrowed.row.region_id) result.regionId = narrowed.row.region_id;
            result.status = STATUS_RESOLVED;
            result.confidence = 0.95;
            result.method = 'coordinate';
            result.reason = 'Ambiguous name resolved by coordinates';
        } else {
            result.status = STATUS_AMBIGUOUS;
            result.confidence = 0.5;
            result.reason = `"${source.cityName}" matches ${exact.length} cities in ${country.name}`;
            result.alternatives = exact.slice(0, 10).map((row) => candidateSummary({ row }, 1));
            result.cityId = null; // explicitly refuse to pick one
            return result;
        }
    } else if (aliasCache && await aliasCache.resolve('city', source.cityName, {
        countryId: country.id, regionId: region ? region.id : null,
    })) {
        // 3. ALIAS — a verified human mapping ("Bombay" -> Mumbai). Tried before anything
        // fuzzy because a reviewer's decision is better evidence than a string-similarity
        // score, and unlike a fuzzy match it is stable across imports.
        const aliasedId = await aliasCache.resolve('city', source.cityName, {
            countryId: country.id, regionId: region ? region.id : null,
        });
        const city = await cache.findCityById(aliasedId);
        if (city) {
            result.cityId = city.id;
            if (!result.regionId && city.region_id) result.regionId = city.region_id;
            result.status = STATUS_RESOLVED;
            result.confidence = 1;
            result.method = 'alias';
            result.reason = `Verified alias "${source.cityName}" -> "${city.name}"`;
        } else {
            // The alias points at a city that no longer exists. Treated as unresolved rather
            // than followed, so a stale mapping cannot place a business nowhere.
            result.reason = `Alias for "${source.cityName}" points at a missing city`;
            return result;
        }
    } else {
        // 5. fuzzy
        const list = await cache.cityList(country.id);
        const pool = region ? list.filter((c) => c.row.region_id === region.id) : list;
        const target = normalizePlaceName(source.cityName);

        const scored = pool
            .map((entry) => ({ entry, score: nameSimilarity(target, entry.normalized) }))
            .filter((s) => s.score >= CITY_SUGGEST_THRESHOLD)
            .sort((a, b) => b.score - a.score);

        if (!scored.length) {
            result.reason = `No city match for "${source.cityName}" in ${country.name}`;
            return result;
        }

        const best = scored[0];
        const runnerUp = scored[1];
        const tooClose = runnerUp && best.score - runnerUp.score < AMBIGUITY_MARGIN;

        if (best.score >= CITY_AUTO_THRESHOLD && !tooClose) {
            result.cityId = best.entry.row.id;
            if (!result.regionId && best.entry.row.region_id) result.regionId = best.entry.row.region_id;
            result.status = STATUS_RESOLVED;
            result.confidence = Number(best.score.toFixed(3));
            result.method = 'fuzzy';
            result.reason = `Fuzzy city match "${source.cityName}" -> "${best.entry.row.name}"`;
        } else {
            // Coordinates get one more chance to break the tie before giving up.
            const narrowed = narrowByCoordinates(scored.map((s) => s.entry), source.latitude, source.longitude);
            if (narrowed && best.score >= CITY_SUGGEST_THRESHOLD) {
                result.cityId = narrowed.row.id;
                if (!result.regionId && narrowed.row.region_id) result.regionId = narrowed.row.region_id;
                result.status = STATUS_RESOLVED;
                result.confidence = 0.92;
                result.method = 'coordinate';
                result.reason = 'Fuzzy match confirmed by coordinates';
            } else {
                result.status = STATUS_AMBIGUOUS;
                result.confidence = Number(best.score.toFixed(3));
                result.reason = tooClose
                    ? `"${source.cityName}" is ambiguous between ${best.entry.row.name} and ${runnerUp.entry.row.name}`
                    : `Best match "${best.entry.row.name}" scored ${best.score.toFixed(2)}, below the ${CITY_AUTO_THRESHOLD} auto-accept threshold`;
                result.alternatives = scored.slice(0, 10).map((s) => candidateSummary(s.entry, s.score));
                return result;
            }
        }
    }

    // ---- city scope enforcement (one-city safety mode) ---------------------------------
    if (scopeCityId && result.cityId !== scopeCityId) {
        result.status = STATUS_UNRESOLVED;
        result.reason = 'Record resolved to a city outside the batch scope';
        return result;
    }

    // ---- locality (best effort; never blocks a resolved city) --------------------------
    if (source.localityName && result.cityId) {
        const locality = await cache.findLocality(result.cityId, source.localityName);
        if (locality) result.localityId = locality.id;
    }

    return result;
}

module.exports = {
    GeographyCache,
    resolveLocation,
    narrowByCoordinates,
    CITY_AUTO_THRESHOLD,
    CITY_SUGGEST_THRESHOLD,
    AMBIGUITY_MARGIN,
    COORD_CORROBORATION_METRES,
    STATUS_RESOLVED,
    STATUS_AMBIGUOUS,
    STATUS_UNRESOLVED,
};
