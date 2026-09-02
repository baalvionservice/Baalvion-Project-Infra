'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseQuery, registerDriver, createSearchService } = require('../../service/directory/searchService');

test('natural-language location queries are split into term and location', () => {
    assert.deepEqual(parseQuery('restaurants in Mumbai'), { term: 'restaurants', locationTerm: 'Mumbai' });
    assert.deepEqual(parseQuery('lawyers in London'), { term: 'lawyers', locationTerm: 'London' });
    assert.deepEqual(parseQuery('hotels in Dubai'), { term: 'hotels', locationTerm: 'Dubai' });
    assert.deepEqual(parseQuery('plumbers near California'), { term: 'plumbers', locationTerm: 'California' });
});

test('a bare term has no location component', () => {
    assert.deepEqual(parseQuery('dentists'), { term: 'dentists', locationTerm: null });
    assert.deepEqual(parseQuery('  '), { term: '', locationTerm: null });
});

test('multi-word locations survive the split', () => {
    assert.deepEqual(parseQuery('dentists in New York City'), { term: 'dentists', locationTerm: 'New York City' });
});

test('the driver is swappable without touching callers', () => {
    // This is the whole point of the abstraction: OpenSearch later = one registered class.
    class FakeDriver {
        constructor() { this.name = 'fake'; }
        async search() { return { results: [], total: 0, page: 1, perPage: 20, driver: this.name }; }
    }
    registerDriver('fake', FakeDriver);
    const svc = createSearchService({}, 'fake');
    assert.equal(svc.name, 'fake');
});

test('an unknown driver fails loudly rather than silently falling back', () => {
    assert.throws(() => createSearchService({}, 'does-not-exist'), /Unknown directory search driver/);
});
