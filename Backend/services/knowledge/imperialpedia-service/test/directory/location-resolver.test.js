'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
    resolveLocation, STATUS_RESOLVED, STATUS_AMBIGUOUS, STATUS_UNRESOLVED, CITY_AUTO_THRESHOLD,
} = require('../../service/directory/locationResolverService');
const { normalizePlaceName } = require('../../service/directory/normalizationService');

// The resolver takes its geography through a cache object, so it can be exercised against a
// fixture without a database. That seam is why these safety rules are cheap to assert.
function fakeCache({ countries = [], regions = [], cities = [], localities = [] }) {
    return {
        async findCountry({ name, code }) {
            const n = normalizePlaceName(name);
            return countries.find((c) =>
                (code && (c.iso2 === String(code).toUpperCase() || c.iso3 === String(code).toUpperCase()))
                || (n && normalizePlaceName(c.name) === n)) || null;
        },
        async findRegion(countryId, { name, code }) {
            const n = normalizePlaceName(name);
            return regions.find((r) => r.country_id === countryId
                && ((code && r.code === code) || (n && normalizePlaceName(r.name) === n))) || null;
        },
        async findCitiesExact(countryId, name, regionId) {
            const n = normalizePlaceName(name);
            return cities.filter((c) => c.country_id === countryId
                && normalizePlaceName(c.name) === n
                && (!regionId || c.region_id === regionId));
        },
        async cityList(countryId) {
            return cities.filter((c) => c.country_id === countryId)
                .map((row) => ({ row, normalized: normalizePlaceName(row.name) }));
        },
        async findLocality(cityId, name) {
            const n = normalizePlaceName(name);
            return localities.find((l) => l.city_id === cityId && normalizePlaceName(l.name) === n) || null;
        },
    };
}

const US = { id: 'us', name: 'United States', iso2: 'US', iso3: 'USA' };
const TX = { id: 'tx', country_id: 'us', name: 'Texas', code: 'TX' };
const IL = { id: 'il', country_id: 'us', name: 'Illinois', code: 'IL' };
const MO = { id: 'mo', country_id: 'us', name: 'Missouri', code: 'MO' };
const CA = { id: 'ca', country_id: 'us', name: 'California', code: 'CA' };

const AUSTIN = { id: 'austin', country_id: 'us', region_id: 'tx', name: 'Austin', latitude: 30.2672, longitude: -97.7431 };
const SF = { id: 'sf', country_id: 'us', region_id: 'ca', name: 'San Francisco', latitude: 37.7749, longitude: -122.4194 };
const SPRINGFIELD_IL = { id: 'spr-il', country_id: 'us', region_id: 'il', name: 'Springfield', latitude: 39.7817, longitude: -89.6501 };
const SPRINGFIELD_MO = { id: 'spr-mo', country_id: 'us', region_id: 'mo', name: 'Springfield', latitude: 37.2090, longitude: -93.2923 };

const cache = fakeCache({
    countries: [US],
    regions: [TX, IL, MO, CA],
    cities: [AUSTIN, SF, SPRINGFIELD_IL, SPRINGFIELD_MO],
    localities: [{ id: 'downtown', city_id: 'austin', name: 'Downtown' }],
});

test('exact city match resolves with full confidence', async () => {
    const r = await resolveLocation(cache, { countryName: 'United States', regionName: 'Texas', cityName: 'Austin' });
    assert.equal(r.status, STATUS_RESOLVED);
    assert.equal(r.cityId, 'austin');
    assert.equal(r.regionId, 'tx');
    assert.equal(r.confidence, 1);
});

test('country resolves by ISO code as well as name', async () => {
    const r = await resolveLocation(cache, { countryCode: 'US', cityName: 'Austin' });
    assert.equal(r.status, STATUS_RESOLVED);
    assert.equal(r.countryId, 'us');
});

test('a close misspelling resolves via fuzzy match', async () => {
    // "San Fransisco" is exactly the case the spec calls out as safe to auto-correct.
    const r = await resolveLocation(cache, { countryName: 'United States', cityName: 'San Fransisco' });
    assert.equal(r.status, STATUS_RESOLVED);
    assert.equal(r.cityId, 'sf');
    assert.ok(r.confidence >= CITY_AUTO_THRESHOLD);
});

test('an ambiguous name is NEVER auto-assigned', async () => {
    // The single most important rule in this file. Two real Springfields exist; picking one
    // would put a business at a URL in the wrong state, invisibly.
    const r = await resolveLocation(cache, { countryName: 'United States', cityName: 'Springfield' });
    assert.equal(r.status, STATUS_AMBIGUOUS);
    assert.equal(r.cityId, null, 'must refuse to choose');
    assert.ok(r.alternatives.length >= 2, 'reviewer needs to see the candidates');
    assert.match(r.reason, /matches 2 cities/);
});

test('an ambiguous name IS resolved when coordinates disambiguate it', async () => {
    const r = await resolveLocation(cache, {
        countryName: 'United States', cityName: 'Springfield',
        latitude: 39.78, longitude: -89.65, // sitting on Springfield, Illinois
    });
    assert.equal(r.status, STATUS_RESOLVED);
    assert.equal(r.cityId, 'spr-il');
    assert.match(r.reason, /coordinates/);
});

test('an ambiguous name stays ambiguous when a region narrows it to one', async () => {
    const r = await resolveLocation(cache, {
        countryName: 'United States', regionName: 'Missouri', cityName: 'Springfield',
    });
    assert.equal(r.status, STATUS_RESOLVED);
    assert.equal(r.cityId, 'spr-mo');
});

test('an unknown city is unresolved, not guessed', async () => {
    const r = await resolveLocation(cache, { countryName: 'United States', cityName: 'Nowheresville' });
    assert.equal(r.status, STATUS_UNRESOLVED);
    assert.equal(r.cityId, null);
    assert.match(r.reason, /No city match/);
});

test('an unknown country is unresolved', async () => {
    const r = await resolveLocation(cache, { countryName: 'Atlantis', cityName: 'Austin' });
    assert.equal(r.status, STATUS_UNRESOLVED);
    assert.match(r.reason, /Unknown country/);
});

test('a weak fuzzy match goes to review rather than being accepted', async () => {
    const r = await resolveLocation(cache, { countryName: 'United States', cityName: 'Austen City' });
    assert.notEqual(r.status, STATUS_RESOLVED);
    assert.equal(r.cityId, null);
});

test('country-level records resolve when the batch is not city-scoped', async () => {
    const r = await resolveLocation(cache, { countryName: 'United States' });
    assert.equal(r.status, STATUS_RESOLVED);
    assert.equal(r.cityId, null);
    assert.equal(r.countryId, 'us');
});

test('one-city safety mode rejects a record from another city', async () => {
    const r = await resolveLocation(cache,
        { countryName: 'United States', cityName: 'San Francisco' },
        { scopeCountryId: 'us', scopeCityId: 'austin' });
    assert.equal(r.status, STATUS_UNRESOLVED);
    assert.match(r.reason, /outside the batch scope/);
});

test('one-city safety mode rejects a record from another country', async () => {
    const r = await resolveLocation(cache,
        { countryName: 'United States', cityName: 'Austin' },
        { scopeCountryId: 'ie' });
    assert.equal(r.status, STATUS_UNRESOLVED);
    assert.match(r.reason, /outside the batch scope/);
});

test('one-city safety mode rejects a record with no city at all', async () => {
    const r = await resolveLocation(cache,
        { countryName: 'United States' },
        { scopeCountryId: 'us', scopeCityId: 'austin' });
    assert.equal(r.status, STATUS_UNRESOLVED);
    assert.match(r.reason, /city-scoped/);
});

test('a locality is attached when it matches, and never blocks the city', async () => {
    const withLocality = await resolveLocation(cache, { countryName: 'United States', cityName: 'Austin', localityName: 'Downtown' });
    assert.equal(withLocality.localityId, 'downtown');

    const unknownLocality = await resolveLocation(cache, { countryName: 'United States', cityName: 'Austin', localityName: 'Nowhere District' });
    assert.equal(unknownLocality.status, STATUS_RESOLVED);
    assert.equal(unknownLocality.localityId, null);
});
