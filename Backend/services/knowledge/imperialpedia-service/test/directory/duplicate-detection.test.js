'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const dd = require('../../service/directory/duplicateDetectionService');

const biz = (over = {}) => ({
    id: 'a', name: 'Example Business', city_id: 'city-1',
    phone: null, website: null, latitude: null, longitude: null,
    address_line_1: null, postal_code: null, ...over,
});

test('identical phone and website is a high-confidence duplicate', () => {
    const a = biz({ id: 'a', phone: '+44 20 7946 0101', website: 'https://example.com' });
    const b = biz({ id: 'b', phone: '+442079460101', website: 'https://www.example.com/contact' });
    const { confidence, band, signals } = dd.scorePair(a, b);
    assert.equal(signals.phone, true);
    assert.equal(signals.website_domain, true);
    assert.ok(confidence >= dd.AUTO_MERGE_THRESHOLD, `expected >= auto threshold, got ${confidence}`);
    assert.equal(band, dd.BAND_AUTO);
});

test('a chain name in two different cities is NOT a duplicate', () => {
    // The single most important false-positive to avoid: merging two real branches would
    // silently delete a legitimate listing.
    const a = biz({ id: 'a', name: 'Coffee House', city_id: 'london' });
    const b = biz({ id: 'b', name: 'Coffee House', city_id: 'manchester' });
    const { confidence, band } = dd.scorePair(a, b);
    assert.ok(confidence < dd.REVIEW_THRESHOLD, `expected below review threshold, got ${confidence}`);
    assert.equal(band, dd.BAND_SEPARATE);
});

test('same name in the same city lands in the review band, not auto-merge', () => {
    const a = biz({ id: 'a', name: 'Joe’s Pizza Ltd', city_id: 'c1', address_line_1: '1 High Street' });
    const b = biz({ id: 'b', name: 'Joes Pizza', city_id: 'c1', address_line_1: '1 High Street' });
    const { band, confidence } = dd.scorePair(a, b);
    assert.ok(confidence >= dd.REVIEW_THRESHOLD, `expected review-worthy, got ${confidence}`);
    assert.notEqual(band, dd.BAND_AUTO, 'name+address alone must never auto-merge');
});

test('coordinates within metres count as the same premises', () => {
    const a = biz({ id: 'a', latitude: 51.5072178, longitude: -0.1275862 });
    const b = biz({ id: 'b', latitude: 51.5072200, longitude: -0.1275900 });
    const { signals } = dd.scorePair(a, b);
    assert.ok(signals.coordinates !== undefined, 'expected a coordinates signal');
});

test('coordinates far apart produce no proximity signal', () => {
    const a = biz({ id: 'a', latitude: 51.5072178, longitude: -0.1275862 });   // London
    const b = biz({ id: 'b', latitude: 19.0759837, longitude: 72.8776559 });   // Mumbai
    const { signals } = dd.scorePair(a, b);
    assert.equal(signals.coordinates, undefined);
});

test('haversine measures real distance', () => {
    const metres = dd.haversineMetres(51.5072178, -0.1275862, 48.856614, 2.3522219); // London->Paris
    assert.ok(metres > 330000 && metres < 350000, `unexpected distance ${metres}`);
    assert.equal(dd.haversineMetres(null, 1, 2, 3), null);
});

test('name similarity is normalised 0..1', () => {
    assert.equal(dd.nameSimilarity('joes pizza', 'joes pizza'), 1);
    assert.ok(dd.nameSimilarity('joes pizza', 'joes pizzas') > 0.85);
    assert.equal(dd.nameSimilarity('abc', 'completely different string'), 0);
    assert.equal(dd.nameSimilarity('', 'x'), 0);
});

test('banding thresholds are ordered and total', () => {
    assert.equal(dd.bandFor(0.99), dd.BAND_AUTO);
    assert.equal(dd.bandFor(0.70), dd.BAND_REVIEW);
    assert.equal(dd.bandFor(0.10), dd.BAND_SEPARATE);
    assert.ok(dd.AUTO_MERGE_THRESHOLD > dd.REVIEW_THRESHOLD);
});

// --- regression: co-located businesses must not auto-merge ---------------------------------
//
// Found by a real Overture import of Chicago, not by any synthetic fixture — every generated
// record had a unique website, so the case could not arise. In real data, 647 distinct
// businesses shared nm.org, 171 shared uic.edu and 194 shared transitchicago.com, and being
// in the same building supplied every other signal.

test('different businesses in the same building do not auto-merge', () => {
    // Two clinicians at one hospital: same address, coordinates, postcode, city and
    // institutional domain. Everything agrees except the thing that identifies them.
    const shared = {
        city_id: 'city-1', postal_code: '60612',
        latitude: 41.8700, longitude: -87.6700,
        address_line_1: '1801 W Taylor St',
        website: 'https://uic.edu',
    };
    const one = { ...shared, name: 'Dobogai Lisa C' };
    const two = { ...shared, name: 'Jesse Herron' };

    const scored = dd.scorePair(one, two);
    // Location corroborates an identity; it cannot establish one.
    assert.notEqual(scored.band, dd.BAND_AUTO,
        'co-located businesses with different names must never auto-merge');
    assert.equal(scored.band, dd.BAND_REVIEW, 'a human decides instead');
    assert.ok(!scored.signals.name_exact && !scored.signals.name_fuzzy);
});

test('a genuine duplicate at the same address still auto-merges', () => {
    // The rule must not overcorrect: when the NAME agrees too, this is the same listing.
    const shared = {
        city_id: 'city-1', postal_code: '60612',
        latitude: 41.8700, longitude: -87.6700,
        address_line_1: '1801 W Taylor St',
        website: 'https://uic.edu',
    };
    const scored = dd.scorePair(
        { ...shared, name: 'Dobogai Lisa C' },
        { ...shared, name: 'Dobogai Lisa C' },
    );
    assert.equal(scored.band, dd.BAND_AUTO);
});

test('a shared phone plus an agreeing name still auto-merges', () => {
    const scored = dd.scorePair(
        { name: 'Cocula Restaurant', phone: '+1 773 847 2780', city_id: 'c' },
        { name: 'Cocula Restaurant', phone: '+17738472780', city_id: 'c' },
    );
    assert.equal(scored.band, dd.BAND_AUTO);
});

test('chain locations at different addresses stay separate listings', () => {
    // Same brand, same website, same city and postcode — but two different kiosks. A
    // directory needs one listing per LOCATION, and merging them loses the address a
    // customer actually needs. Found in the same real Overture import: 14 Farmer's Fridge
    // locations had collapsed into one.
    const scored = dd.scorePair(
        { name: "Farmer's Fridge", website: 'https://farmersfridge.com', city_id: 'c', postal_code: '60607', address_line_1: '1 S Wacker Dr' },
        { name: "Farmer's Fridge", website: 'https://farmersfridge.com', city_id: 'c', postal_code: '60607', address_line_1: '233 S Halsted St' },
    );
    assert.notEqual(scored.band, dd.BAND_AUTO, 'different addresses must not auto-merge');
});

test('the same listing at the same address still auto-merges', () => {
    // The rule must not overcorrect into never merging anything.
    const scored = dd.scorePair(
        { name: "Farmer's Fridge", website: 'https://farmersfridge.com', city_id: 'c', postal_code: '60607', address_line_1: '1 S Wacker Dr' },
        { name: "Farmer's Fridge", website: 'https://farmersfridge.com', city_id: 'c', postal_code: '60607', address_line_1: '1 S Wacker Drive' },
    );
    assert.equal(scored.band, dd.BAND_AUTO);
});

test('a missing address is unknown, not different', () => {
    // One record without an address must not be pushed out of an otherwise strong match.
    const scored = dd.scorePair(
        { name: 'Cocula Restaurant', phone: '+17738472780', city_id: 'c', address_line_1: '2100 W Division St' },
        { name: 'Cocula Restaurant', phone: '+17738472780', city_id: 'c' },
    );
    assert.equal(scored.band, dd.BAND_AUTO);
});

/**
 * The review queue is a scarce resource.
 *
 * A pending candidate makes BOTH businesses noindex until someone rules on it, so a pair only
 * belongs there if a human could genuinely decide it either way. These assert the cases that
 * must NOT reach it — every one of them was found in real data, where 16,363 pairs had
 * accumulated from two cities and a quarter of Boston was silently unindexable.
 */
test('doctors sharing a clinic switchboard are not duplicates of the clinic', () => {
    // Verbatim shape of the dominant false flag in the Chicago data: individual physicians
    // carrying the health centre's phone and domain, at their own address.
    const doctor = {
        id: 'a', name: 'Dr. Maria S. James-Silva, MD',
        name_normalized: 'dr maria s james silva md',
        phone_normalized: '+13125551000', website_domain: 'esperanzachicago.org',
        address_line_1: '2001 S California Ave', city_id: 'c1', postal_code: '60608',
    };
    const centre = {
        id: 'b', name: 'Esperanza Community Resource Center On Cermak',
        name_normalized: 'esperanza community resource center on cermak',
        phone_normalized: '+13125551000', website_domain: 'esperanzachicago.org',
        address_line_1: '2851 W Cermak Rd', city_id: 'c1', postal_code: '60608',
    };
    const scored = dd.scorePair(doctor, centre);
    assert.equal(scored.band, 'separate',
        `expected separate, got ${scored.band} at ${scored.confidence}`);
});

test('chain branches at different addresses are separated, not queued', () => {
    const mk = (id, addr) => ({
        id, name: "Farmer's Fridge", name_normalized: 'farmers fridge',
        phone_normalized: '+13125552000', website_domain: 'farmersfridge.com',
        address_line_1: addr, city_id: 'c1', postal_code: '60601',
    });
    const scored = dd.scorePair(mk('a', '200 W Madison St'), mk('b', '540 W Madison St'));
    assert.equal(scored.band, 'separate',
        `two branches must not occupy the review queue (got ${scored.band})`);
});

test('same address, different name still goes to a human', () => {
    // Genuinely ambiguous: a rename, or two tenants of one building. This is what the queue
    // is FOR, so narrowing it must not empty it.
    const a = {
        id: 'a', name: 'Blue Door Cafe', name_normalized: 'blue door cafe',
        phone_normalized: '+13125553000', website_domain: 'bluedoor.example',
        address_line_1: '100 N State St', city_id: 'c1', postal_code: '60602',
    };
    const b = {
        id: 'b', name: 'The Blue Door Coffee House', name_normalized: 'the blue door coffee house',
        phone_normalized: '+13125553000', website_domain: 'bluedoor.example',
        address_line_1: '100 N State St', city_id: 'c1', postal_code: '60602',
    };
    const scored = dd.scorePair(a, b);
    assert.notEqual(scored.band, 'separate',
        'an ambiguous same-address pair must still reach review');
});

test('a missing address is unknown, not different', () => {
    // One record lacking an address must not be treated as evidence of a different place —
    // that would separate genuine duplicates whose data is merely sparse.
    const a = {
        id: 'a', name: 'Acme Dental', name_normalized: 'acme dental',
        phone_normalized: '+13125554000', website_domain: 'acmedental.example',
        address_line_1: '55 E Monroe St', city_id: 'c1', postal_code: '60603',
    };
    const b = {
        id: 'b', name: 'Acme Dental', name_normalized: 'acme dental',
        phone_normalized: '+13125554000', website_domain: 'acmedental.example',
        address_line_1: null, city_id: 'c1', postal_code: '60603',
    };
    const scored = dd.scorePair(a, b);
    assert.notEqual(scored.band, 'separate',
        'a sparse duplicate must not be separated for want of an address');
});
