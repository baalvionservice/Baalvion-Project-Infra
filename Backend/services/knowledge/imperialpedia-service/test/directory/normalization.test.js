'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const n = require('../../service/directory/normalizationService');

test('slugify produces clean SEO slugs', () => {
    assert.equal(n.slugify('United States'), 'united-states');
    assert.equal(n.slugify('California'), 'california');
    assert.equal(n.slugify('San Francisco'), 'san-francisco');
    assert.equal(n.slugify('Restaurants'), 'restaurants');
    assert.equal(n.slugify("Joe's Italian Restaurant"), 'joes-italian-restaurant');
});

test('slugify strips accents rather than dropping the characters', () => {
    assert.equal(n.slugify('Café Münchén'), 'cafe-munchen');
    assert.equal(n.slugify('São Paulo'), 'sao-paulo');
    assert.equal(n.slugify('Île-de-France'), 'ile-de-france');
});

test('slugify never returns an empty string', () => {
    // A name that strips to nothing (pure CJK, punctuation) must still yield a usable slug,
    // or every such row would collide on ''.
    assert.equal(n.slugify('東京'), 'listing');
    assert.equal(n.slugify('!!!'), 'listing');
    assert.equal(n.slugify(''), 'listing');
    assert.equal(n.slugify(null), 'listing');
    assert.equal(n.slugify('株式会社', 'business'), 'business');
});

test('slugify collapses separators and trims edges', () => {
    assert.equal(n.slugify('  --Hello   World--  '), 'hello-world');
    assert.equal(n.slugify('A&B  Plumbing'), 'a-b-plumbing');
});

test('normalizeName strips legal suffixes and stopwords for comparison', () => {
    assert.equal(n.normalizeName('Joe’s Pizza Ltd.'), 'joes pizza');
    assert.equal(n.normalizeName('Joe Pizza Limited'), 'joe pizza');
    assert.equal(n.normalizeName('The Coffee House Inc'), 'coffee house');
    // "&" becomes "and", which is then dropped as a stopword — so "Smith & Sons",
    // "Smith and Sons" and "Smith Sons" all reduce to the same comparison key.
    assert.equal(n.normalizeName('Smith & Sons LLC'), 'smith sons');
    assert.equal(n.normalizeName('Smith and Sons'), 'smith sons');
    assert.equal(n.normalizeName('Smith Sons'), 'smith sons');
});

test('normalizePhone yields a comparable key', () => {
    assert.equal(n.normalizePhone('+1 (415) 555-0142'), '+14155550142');
    assert.equal(n.normalizePhone('0044 20 7946 0101'), '+442079460101');
    // National format gains the country code and drops the trunk zero.
    assert.equal(n.normalizePhone('020 7946 0101', '+44'), '+442079460101');
    assert.equal(n.normalizePhone(''), null);
    assert.equal(n.normalizePhone(null), null);
    assert.equal(n.normalizePhone('not a phone'), null);
});

test('extractDomain normalises hosts and rejects dangerous schemes', () => {
    assert.equal(n.extractDomain('https://www.Example.com/path?x=1'), 'example.com');
    assert.equal(n.extractDomain('example.com'), 'example.com');
    assert.equal(n.extractDomain('http://sub.example.co.uk'), 'sub.example.co.uk');
    // Stored-XSS guard: these must never survive normalisation.
    assert.equal(n.extractDomain('javascript:alert(1)'), null);
    assert.equal(n.extractDomain('data:text/html,<script>'), null);
    assert.equal(n.extractDomain('not a url'), null);
    assert.equal(n.extractDomain(null), null);
});

test('completenessScore rewards genuinely useful listings', () => {
    const thin = n.completenessScore({ name: 'Some Business' });
    const full = n.completenessScore({
        name: 'Some Business',
        description: 'A real description of the business.',
        address_line_1: '1 Example Street',
        phone: '+44 20 7946 0101',
        website: 'https://example.com',
        city_id: 'x',
        short_description: 'Short',
        postal_code: 'W1',
        latitude: 51.5,
        email: 'hi@example.com',
    });
    assert.equal(thin, 0);
    assert.equal(full, 100);
    assert.ok(full > thin);
});

test('deriveBusinessFields returns every derived column at once', () => {
    const derived = n.deriveBusinessFields({
        name: 'Joe’s Pizza Ltd',
        phone: '020 7946 0101',
        website: 'www.joespizza.example.com',
    }, { dialCode: '+44' });

    assert.equal(derived.name_normalized, 'joes pizza');
    assert.equal(derived.phone_normalized, '+442079460101');
    assert.equal(derived.website_domain, 'joespizza.example.com');
    assert.equal(typeof derived.completeness_score, 'number');
});
