'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const q = require('../../service/directory/directoryQueryService');

test('pagination is bounded so a crafted request cannot pull the whole table', () => {
    assert.deepEqual(q.paginationFor({ page: 1, perPage: 20 }), { limit: 20, offset: 0, page: 1, perPage: 20 });
    // The guard that matters: an oversized perPage is clamped, never honoured.
    assert.equal(q.paginationFor({ perPage: 1000000 }).limit, q.MAX_PER_PAGE);
    assert.equal(q.paginationFor({ perPage: 500 }).limit, q.MAX_PER_PAGE);
    // 0 / NaN / absent all mean "unspecified" and fall back to the default page size.
    assert.equal(q.paginationFor({ perPage: 0 }).limit, q.DEFAULT_PER_PAGE);
    assert.equal(q.paginationFor({ perPage: 'abc' }).limit, q.DEFAULT_PER_PAGE);
    assert.equal(q.paginationFor({}).limit, q.DEFAULT_PER_PAGE);
    // Negative or non-numeric pages never produce a negative OFFSET.
    assert.equal(q.paginationFor({ page: -5 }).page, 1);
    assert.equal(q.paginationFor({ page: 'abc' }).page, 1);
    assert.ok(q.paginationFor({ page: -5 }).offset >= 0);
});

test('offset follows page correctly', () => {
    assert.equal(q.paginationFor({ page: 3, perPage: 20 }).offset, 40);
    assert.equal(q.paginationFor({ page: 1, perPage: 50 }).offset, 0);
});

const country = { name: 'United States', slug: 'united-states' };
const region = { name: 'California', slug: 'california' };
const city = { name: 'San Francisco', slug: 'san-francisco' };
const category = { name: 'Restaurants', slug: 'restaurants' };
const business = { name: 'Example Co', slug: 'example-co' };

test('breadcrumbs build the full hierarchical trail', () => {
    const crumbs = q.buildBreadcrumbs('/directory', { country, region, city, category, business });
    assert.deepEqual(crumbs.map((c) => c.name), [
        'Directory', 'United States', 'California', 'San Francisco', 'Restaurants', 'Example Co',
    ]);
    assert.equal(crumbs[3].url, '/directory/united-states/california/san-francisco');
    assert.equal(crumbs[5].url, '/directory/united-states/california/san-francisco/restaurants/example-co');
});

test('breadcrumbs degrade gracefully when levels are missing', () => {
    const crumbs = q.buildBreadcrumbs('/directory', { country });
    assert.deepEqual(crumbs.map((c) => c.name), ['Directory', 'United States']);

    // A city with no region (city-state) must still produce a coherent URL.
    const noRegion = q.buildBreadcrumbs('/directory', { country, city });
    assert.equal(noRegion[2].url, '/directory/united-states/san-francisco');
});

test('breadcrumbs on an empty path are just the root', () => {
    assert.deepEqual(q.buildBreadcrumbs('/directory', {}).map((c) => c.name), ['Directory']);
});
