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
