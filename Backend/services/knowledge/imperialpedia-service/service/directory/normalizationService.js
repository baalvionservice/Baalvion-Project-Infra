'use strict';

// Pure, dependency-free normalisation helpers shared by slug generation, duplicate detection
// and import. Kept pure so they are cheap to unit-test and safe to call per-row inside a
// chunked import over millions of records.

// Unicode-aware slugify: decompose accents (Café -> Cafe), drop anything that is not a
// letter/digit, collapse separators. Falls back to a stable placeholder so a business whose
// name is entirely non-Latin (e.g. pure CJK, which strips to empty) still gets a usable slug
// rather than an empty string that would collide with every other such row.
function slugify(value, fallback = 'listing') {
    const base = String(value == null ? '' : value)
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/['’`]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 200)
        .replace(/-+$/g, '');
    return base || fallback;
}

// Comparison key for "is this the same business name?". Strips punctuation, common legal
// suffixes and stop words so "Joe's Pizza Ltd." and "Joe Pizza Limited" collapse together.
const LEGAL_SUFFIXES = new Set([
    'ltd', 'limited', 'llc', 'llp', 'inc', 'incorporated', 'corp', 'corporation',
    'co', 'company', 'plc', 'gmbh', 'bv', 'nv', 'sa', 'srl', 'spa', 'pty', 'pvt',
    'private', 'sarl', 'ag', 'oy', 'ab', 'as', 'kk', 'sdn', 'bhd',
]);
const NAME_STOPWORDS = new Set(['the', 'and', 'of', 'a', 'an']);

function normalizeName(value) {
    if (value == null) return null;
    const tokens = String(value)
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        // Drop apostrophes BEFORE splitting on non-alphanumerics, so "Joe's" collapses to
        // "joes" rather than the two tokens "joe" + "s" — otherwise the possessive form of a
        // name never matches its plain form during duplicate detection.
        .replace(/['\u2019`]/g, '')
        .replace(/&/g, ' and ')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .filter((t) => !LEGAL_SUFFIXES.has(t) && !NAME_STOPWORDS.has(t));
    const out = tokens.join(' ').slice(0, 255);
    return out || null;
}

// Comparison key for PLACE names. Deliberately different from normalizeName: place names
// must keep their articles and small words. "The Hague" is not "Hague", and "Los Angeles"
// would lose meaning if stopwords were stripped. Accents are folded and punctuation dropped
// so "Zurich"/"Zürich" and "Saint-Denis"/"Saint Denis" compare equal.
function normalizePlaceName(value) {
    if (value == null) return null;
    const out = String(value)
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/['\u2019`]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .replace(/\s+/g, ' ');
    return out || null;
}

// Digits-only comparison key, E.164-ish when a country dial code is known.
// Deliberately not a full libphonenumber parse — this is a dedup/search key, not a
// display or dialling value, and the raw `phone` column keeps the original verbatim.
function normalizePhone(value, dialCode = null) {
    if (value == null) return null;
    const raw = String(value).trim();
    if (!raw) return null;
    const hadPlus = raw.startsWith('+');
    let digits = raw.replace(/[^\d]/g, '');
    if (!digits) return null;
    // Strip common international access prefix so 00-44… and +44… agree.
    if (!hadPlus && digits.startsWith('00')) digits = digits.slice(2);
    if (!hadPlus && dialCode) {
        const cc = String(dialCode).replace(/[^\d]/g, '');
        // National-format number: prepend the country code, dropping a single trunk 0.
        if (cc && !digits.startsWith(cc)) {
            const national = digits.replace(/^0+/, '');
            digits = cc + national;
        }
    }
    return ('+' + digits).slice(0, 24);
}

// Registrable-ish domain for dedup: lowercase host, no scheme, no www, no port/path.
// Returns null for anything that is not an http(s) URL so javascript:/data: never survives.
function extractDomain(website) {
    if (website == null) return null;
    const raw = String(website).trim();
    if (!raw) return null;
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
    let parsed;
    try {
        parsed = new URL(withScheme);
    } catch {
        return null;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (!host || !host.includes('.')) return null;
    return host.slice(0, 255);
}

// 0-100 signal for how much real content a listing carries. Drives indexability: a stub with
// only a name must never be offered to Google as an indexable page. Weights favour the fields
// that actually make a profile useful to a human.
const COMPLETENESS_WEIGHTS = [
    ['description', 25],
    ['address_line_1', 15],
    ['phone', 15],
    ['website', 15],
    ['city_id', 10],
    ['short_description', 8],
    ['postal_code', 5],
    ['latitude', 4],
    ['email', 3],
];

function completenessScore(business) {
    if (!business) return 0;
    let score = 0;
    for (const [field, weight] of COMPLETENESS_WEIGHTS) {
        const v = business[field];
        if (v !== null && v !== undefined && String(v).trim() !== '') score += weight;
    }
    return Math.max(0, Math.min(100, score));
}

// Everything derived, in one call — used by both the write path and the importer so the two
// can never drift apart.
function deriveBusinessFields(business, { dialCode = null } = {}) {
    return {
        name_normalized: normalizeName(business.name),
        phone_normalized: normalizePhone(business.phone, dialCode),
        website_domain: extractDomain(business.website),
        completeness_score: completenessScore(business),
    };
}

module.exports = {
    slugify,
    normalizeName,
    normalizePlaceName,
    normalizePhone,
    extractDomain,
    completenessScore,
    deriveBusinessFields,
    COMPLETENESS_WEIGHTS,
};
