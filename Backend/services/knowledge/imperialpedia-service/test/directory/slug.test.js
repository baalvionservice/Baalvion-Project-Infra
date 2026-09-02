'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const slugService = require('../../service/directory/slugService');

// `generateUniqueSlug` takes an injected `exists` predicate, so collision behaviour is
// testable without a database.
const existsIn = (taken) => async (candidate) => taken.has(candidate);

test('a free slug is used verbatim', async () => {
    const slug = await slugService.generateUniqueSlug('Joe’s Italian Restaurant', existsIn(new Set()));
    assert.equal(slug, 'joes-italian-restaurant');
});

test('duplicate names get a numeric suffix, first writer keeps the clean slug', async () => {
    const taken = new Set(['business-a']);
    assert.equal(await slugService.generateUniqueSlug('Business A', existsIn(taken)), 'business-a-2');

    taken.add('business-a-2');
    assert.equal(await slugService.generateUniqueSlug('Business A', existsIn(taken)), 'business-a-3');

    taken.add('business-a-3');
    assert.equal(await slugService.generateUniqueSlug('Business A', existsIn(taken)), 'business-a-4');
});

test('reserved words cannot become a public slug', () => {
    // Otherwise a country named "Search" would shadow /directory/search.
    assert.ok(slugService.isReserved('directory'));
    assert.ok(slugService.isReserved('search'));
    assert.ok(slugService.isReserved('admin'));
    assert.ok(slugService.isReserved('sitemap'));
    assert.ok(!slugService.isReserved('restaurants'));
});

test('a reserved name is suffixed instead of shadowing a route', async () => {
    const slug = await slugService.generateUniqueSlug('Search', existsIn(new Set()));
    assert.equal(slug, 'search-listing');
    assert.ok(!slugService.isReserved(slug));
});

test('pathological collisions fall back to a random suffix rather than looping', async () => {
    // 500 identical names in one city must not hang a bulk import.
    const taken = new Set(['x']);
    for (let i = 2; i <= 500; i += 1) taken.add(`x-${i}`);
    const slug = await slugService.generateUniqueSlug('X', existsIn(taken), { maxAttempts: 500 });
    assert.ok(slug.startsWith('x-'));
    assert.ok(!taken.has(slug));
});

test('names that strip to nothing still produce a distinct usable slug', async () => {
    const slug = await slugService.generateUniqueSlug('!!!', existsIn(new Set(['listing'])), { fallback: 'listing' });
    assert.equal(slug, 'listing-2');
});
