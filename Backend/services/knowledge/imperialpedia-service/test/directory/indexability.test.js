'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const idx = require('../../service/directory/indexabilityService');

// These rules are the guard against mass-generated thin pages harming search quality and
// AdSense standing, so they are asserted explicitly rather than left to a reviewer's memory.

test('a listing with enough businesses is indexable', () => {
    const d = idx.forListing({ businessCount: 25, hasDescription: true });
    assert.equal(d.indexable, true);
    assert.equal(d.robots, 'index, follow');
});

test('a thin listing is noindex but still followed', () => {
    const d = idx.forListing({ businessCount: 1 });
    assert.equal(d.indexable, false);
    // follow, not nofollow: link equity should still reach the businesses that do qualify.
    assert.equal(d.robots, 'noindex, follow');
});

test('an empty listing is never indexable', () => {
    assert.equal(idx.forListing({ businessCount: 0 }).indexable, false);
});

test('few businesses with no unique copy is treated as thin', () => {
    assert.equal(idx.forListing({ businessCount: 5, hasDescription: false }).indexable, false);
    assert.equal(idx.forListing({ businessCount: 5, hasDescription: true }).indexable, true);
});

test('paginated pages beyond the first are not indexed', () => {
    assert.equal(idx.forListing({ businessCount: 500, hasDescription: true, page: 2 }).indexable, false);
    assert.equal(idx.forListing({ businessCount: 500, hasDescription: true, page: 1 }).indexable, true);
});

test('an inactive location is not indexable regardless of count', () => {
    assert.equal(idx.forListing({ businessCount: 999, isActive: false }).indexable, false);
});

test('a complete active business profile is indexable', () => {
    const d = idx.forBusiness({ status: 'active', completeness_score: 80 });
    assert.equal(d.indexable, true);
});

test('thin, non-active and duplicate profiles are not indexable', () => {
    assert.equal(idx.forBusiness({ status: 'active', completeness_score: 10 }).indexable, false);
    assert.equal(idx.forBusiness({ status: 'draft', completeness_score: 100 }).indexable, false);
    assert.equal(idx.forBusiness({ status: 'closed', completeness_score: 100 }).indexable, false);
    assert.equal(idx.forBusiness({ status: 'active', completeness_score: 100, duplicate_of_id: 'x' }).indexable, false);
    assert.equal(idx.forBusiness(null).indexable, false);
});

test('empty location+category combinations are not rendered at all', () => {
    assert.equal(idx.shouldRenderCombination({ businessCount: 0 }), false);
    assert.equal(idx.shouldRenderCombination({ businessCount: 1 }), true);
});

test('only indexable URLs are eligible for the sitemap', () => {
    assert.equal(idx.belongsInSitemap(idx.forBusiness({ status: 'active', completeness_score: 90 })), true);
    assert.equal(idx.belongsInSitemap(idx.forBusiness({ status: 'draft', completeness_score: 90 })), false);
    assert.equal(idx.belongsInSitemap(idx.forListing({ businessCount: 0 })), false);
});
