'use strict';

// Common source-adapter contract.
//
// Every adapter exposes the same shape:
//
//   async *records() -> { rowNumber, sourceReference, raw, normalized }
//
// so the pipeline never knows whether the data came from CSV, NDJSON or an API feed. Adding
// a provider means adding an adapter, not touching the importer.
//
// Column mapping is configuration, not code: no two providers use the same headers, and
// hardcoding one provider's names guarantees the next one needs a code change.

/** Our internal record shape. Adapters map into exactly this. */
const NORMALIZED_FIELDS = [
    'name', 'legalName',
    'countryName', 'countryCode', 'regionName', 'regionCode', 'cityName', 'localityName',
    'addressLine1', 'addressLine2', 'postalCode',
    'phone', 'email', 'website',
    'latitude', 'longitude',
    'description', 'shortDescription',
    'categories', 'sourceReference',
];

/**
 * Default mapping — a reasonable starting point covering the column names most providers
 * use. Every entry is overridable per batch via source_config.columnMapping.
 *
 * A value may be a single source column or a list of fallbacks tried in order.
 */
const DEFAULT_COLUMN_MAPPING = {
    name: ['name', 'business_name', 'company_name', 'title'],
    legalName: ['legal_name', 'registered_name'],
    countryName: ['country', 'country_name'],
    countryCode: ['country_code', 'iso2', 'country_iso'],
    regionName: ['state', 'region', 'province', 'state_name'],
    regionCode: ['state_code', 'region_code'],
    cityName: ['city', 'city_name', 'town', 'locality'],
    localityName: ['neighborhood', 'district', 'suburb', 'area'],
    addressLine1: ['address', 'address_line_1', 'street_address', 'street'],
    addressLine2: ['address_line_2', 'address2'],
    postalCode: ['postal_code', 'zip', 'zipcode', 'postcode'],
    phone: ['phone', 'telephone', 'phone_number'],
    email: ['email', 'email_address'],
    website: ['website', 'url', 'web'],
    latitude: ['latitude', 'lat'],
    longitude: ['longitude', 'lng', 'lon', 'long'],
    description: ['description', 'about'],
    shortDescription: ['short_description', 'tagline'],
    categories: ['category', 'categories', 'business_category', 'primary_category'],
    sourceReference: ['external_id', 'id', 'source_id', 'place_id'],
};

/** Splits a multi-value category cell ("Restaurant; Cafe" / "a|b" / "a,b"). */
function splitCategories(value) {
    if (value === null || value === undefined) return [];
    if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
    const text = String(value).trim();
    if (!text) return [];
    return text.split(/[;|,]/).map((v) => v.trim()).filter(Boolean);
}

/** Empty string is absence, not a value — otherwise '' overwrites real data on re-import. */
function clean(value) {
    if (value === null || value === undefined) return null;
    const text = String(value).trim();
    return text === '' ? null : text;
}

function toNumber(value) {
    const text = clean(value);
    if (text === null) return null;
    const n = Number(text);
    return Number.isFinite(n) ? n : null;
}

/**
 * Applies a column mapping to one raw row object, producing the internal record shape.
 * Unknown/missing columns simply yield null — a provider omitting a field is normal.
 */
function mapRow(raw, columnMapping = {}) {
    const mapping = { ...DEFAULT_COLUMN_MAPPING, ...columnMapping };
    const pick = (field) => {
        const candidates = mapping[field];
        if (!candidates) return null;
        for (const key of Array.isArray(candidates) ? candidates : [candidates]) {
            if (Object.prototype.hasOwnProperty.call(raw, key)) {
                const value = clean(raw[key]);
                if (value !== null) return value;
            }
        }
        return null;
    };

    return {
        name: pick('name'),
        legalName: pick('legalName'),
        countryName: pick('countryName'),
        countryCode: pick('countryCode'),
        regionName: pick('regionName'),
        regionCode: pick('regionCode'),
        cityName: pick('cityName'),
        localityName: pick('localityName'),
        addressLine1: pick('addressLine1'),
        addressLine2: pick('addressLine2'),
        postalCode: pick('postalCode'),
        phone: pick('phone'),
        email: pick('email'),
        website: pick('website'),
        latitude: toNumber(pick('latitude')),
        longitude: toNumber(pick('longitude')),
        description: pick('description'),
        shortDescription: pick('shortDescription'),
        categories: splitCategories(pick('categories')),
        sourceReference: pick('sourceReference'),
    };
}

/** Base class — adapters implement rawRows(). */
class SourceAdapter {
    constructor({ columnMapping = {} } = {}) {
        this.columnMapping = columnMapping;
    }

    /* eslint-disable-next-line require-yield */
    async *rawRows() {
        throw new Error('SourceAdapter.rawRows() must be implemented by a subclass');
    }

    async *records() {
        for await (const { rowNumber, raw } of this.rawRows()) {
            const normalized = mapRow(raw, this.columnMapping);
            yield { rowNumber, sourceReference: normalized.sourceReference, raw, normalized };
        }
    }
}

module.exports = {
    SourceAdapter,
    NORMALIZED_FIELDS,
    DEFAULT_COLUMN_MAPPING,
    mapRow,
    splitCategories,
    clean,
    toNumber,
};
