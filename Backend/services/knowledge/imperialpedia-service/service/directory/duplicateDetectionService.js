'use strict';

const { Op } = require('sequelize');
const { normalizeName, normalizePhone, extractDomain } = require('./normalizationService');

// Phase 12 — duplicate detection foundation.
//
// Scope note: this is deliberately NOT an AI/ML deduplication system. It is a transparent,
// weighted-signal scorer with clean boundaries, so the expensive version can replace
// `scorePair` later without any caller changing.
//
// The governing rule is that uncertain records are never merged automatically. Candidates are
// banded and anything below the auto threshold lands in a human review queue
// (directory_duplicate_candidates), because a wrong auto-merge silently destroys a real
// business's listing and is far more damaging than a duplicate sitting in the index.

// Weighted signals. Phone and website are near-identifying; name alone never is.
// Calibrated against the cases in test/directory/duplicate-detection.test.js. The weights
// are set so that the combinations a human would call "obviously worth a look" clear
// REVIEW_THRESHOLD, while no single weak signal can reach AUTO_MERGE_THRESHOLD alone:
//   phone alone .................... 0.50  -> review
//   name + address + same city ..... 0.65  -> review
//   phone + website + name ......... 1.00  -> auto
//   same name, different city ...... 0.25  -> separate (capped; chain branches)
const SIGNAL_WEIGHTS = {
    phone: 0.50,
    website_domain: 0.35,
    name_exact: 0.35,
    name_fuzzy: 0.20,
    same_city: 0.10,
    postal_code: 0.10,
    coordinates: 0.20,
    address: 0.20,
};

// Banding. Tuned conservatively: below 0.90 a human decides. Missing a duplicate is
// recoverable; a wrong auto-merge destroys a real listing, so the auto bar stays high.
const AUTO_MERGE_THRESHOLD = 0.90;
const REVIEW_THRESHOLD = 0.50;

const BAND_AUTO = 'auto_merge';
const BAND_REVIEW = 'review';
const BAND_SEPARATE = 'separate';

// Normalised Levenshtein similarity, 0..1. Short-circuits on large length gaps so a bulk
// sweep never pays for an O(n*m) matrix it cannot possibly need.
function nameSimilarity(a, b) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    const maxLen = Math.max(a.length, b.length);
    if (maxLen === 0) return 0;
    if (Math.abs(a.length - b.length) / maxLen > 0.5) return 0;

    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i += 1) {
        const curr = [i];
        for (let j = 1; j <= b.length; j += 1) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
        }
        prev = curr;
    }
    return 1 - prev[b.length] / maxLen;
}

// Great-circle distance in metres. Used to tell "same building" from "same city".
function haversineMetres(lat1, lon1, lat2, lon2) {
    if ([lat1, lon1, lat2, lon2].some((v) => v === null || v === undefined || v === '')) return null;
    const R = 6371000;
    const toRad = (d) => (Number(d) * Math.PI) / 180;
    const dLat = toRad(lat2) - toRad(lat1);
    const dLon = toRad(lon2) - toRad(lon1);
    const h = Math.sin(dLat / 2) ** 2
        + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Score one pair. Pure — no DB access — so it is trivially unit-testable and can be swapped
// for a smarter implementation behind the same signature.
const ADDRESS_SAME = 'same';
const ADDRESS_DIFFERENT = 'different';
const ADDRESS_UNKNOWN = 'unknown';

/**
 * Street-type abbreviations, expanded to a canonical form before comparison.
 *
 * Deterministic beats fuzzy here. "123 main st" and "123 main street" are the same address,
 * and no similarity threshold recognises that without also accepting "100 n state st" and
 * "200 n state st" — so the variance is removed rather than tolerated. Directional prefixes
 * are left alone: "N Main St" and "S Main St" are genuinely different streets.
 */
const STREET_TYPES = {
    st: 'street', str: 'street', ave: 'avenue', av: 'avenue', rd: 'road',
    blvd: 'boulevard', blv: 'boulevard', dr: 'drive', drv: 'drive', ln: 'lane',
    ct: 'court', crt: 'court', pl: 'place', plz: 'plaza', pkwy: 'parkway',
    pky: 'parkway', hwy: 'highway', sq: 'square', ter: 'terrace', terr: 'terrace',
    cir: 'circle', trl: 'trail', way: 'way', expy: 'expressway',
};

/**
 * Canonical street form: street types AND compass directions expanded to one spelling, so
 * "w wacker dr" and "west wacker drive" become the same string.
 *
 * Directions are rewritten here as well as compared separately — comparing alone leaves
 * "w" and "west" in the strings, which then fail an equality test they should pass.
 */
function canonicalStreet(street) {
    return String(street || '')
        .split(/\s+/)
        .map((word) => DIRECTIONS[word] || STREET_TYPES[word] || word)
        .join(' ')
        .trim();
}

/**
 * Compass prefixes. Like the house number, a short token carrying large discriminating power:
 * "10 N Main St" and "10 S Main St" are different addresses that a similarity score reads as
 * near-identical, because one character out of thirteen has changed.
 */
const DIRECTIONS = {
    n: 'n', north: 'n', s: 's', south: 's', e: 'e', east: 'e', w: 'w', west: 'w',
    ne: 'ne', northeast: 'ne', nw: 'nw', northwest: 'nw',
    se: 'se', southeast: 'se', sw: 'sw', southwest: 'sw',
};

/** The leading compass direction of a street, or null. */
function directionOf(street) {
    const first = String(street || '').trim().split(/\s+/)[0];
    return DIRECTIONS[first] || null;
}

/** Leading house number, when the address starts with one. "221b" counts as 221b. */
function houseNumber(address) {
    const match = /^(\d+[a-z]?)\b/.exec(address || '');
    return match ? match[1] : null;
}

/**
 * Compares two street addresses STRUCTURALLY.
 *
 * String similarity is the wrong tool here, and measurably so:
 *
 *   "123 main st"    vs "123 main street"  -> 0.733   (the SAME address)
 *   "100 n state st" vs "200 n state st"   -> 0.929   (DIFFERENT addresses)
 *
 * The different pair scores HIGHER than the identical one, because the house number — the
 * most discriminating part of an address — is the smallest fraction of the string. No
 * threshold separates those two cases, so the previous `similarity >= 0.9` test awarded a
 * full address match to two different buildings on the same street.
 *
 * So the number is compared EXACTLY and the street fuzzily:
 *
 *   different house numbers        -> definitively different, whatever the street reads like
 *   same number + similar street   -> same
 *   anything else                  -> unknown, which contributes nothing either way
 *
 * `unknown` matters as much as the other two: a missing address must not be read as evidence
 * of difference, or a sparse record would be pushed away from a match it genuinely belongs to.
 */
function compareAddresses(aAddr, bAddr) {
    if (!aAddr || !bAddr) return ADDRESS_UNKNOWN;

    const aNum = houseNumber(aAddr);
    const bNum = houseNumber(bAddr);
    if (aNum && bNum && aNum !== bNum) return ADDRESS_DIFFERENT;

    const aStreet = canonicalStreet(aAddr.replace(/^\d+[a-z]?\b/, '').trim());
    const bStreet = canonicalStreet(bAddr.replace(/^\d+[a-z]?\b/, '').trim());
    if (!aStreet || !bStreet) return ADDRESS_UNKNOWN;

    // A differing compass prefix is definitive, for the same reason the house number is:
    // one character of difference, an entirely different street.
    const aDir = directionOf(aStreet);
    const bDir = directionOf(bStreet);
    if (aDir && bDir && aDir !== bDir) return ADDRESS_DIFFERENT;

    // With abbreviations already expanded, an exact match covers the ordinary case and the
    // threshold only has to absorb residual noise (punctuation, a unit suffix). The exact
    // house-number test above is what actually prevents a false match.
    if (aStreet === bStreet) return ADDRESS_SAME;
    if (nameSimilarity(aStreet, bStreet) >= 0.85) return ADDRESS_SAME;
    return ADDRESS_DIFFERENT;
}

function scorePair(a, b) {
    const signals = {};
    let score = 0;

    const aPhone = a.phone_normalized || normalizePhone(a.phone);
    const bPhone = b.phone_normalized || normalizePhone(b.phone);
    if (aPhone && bPhone && aPhone === bPhone) {
        signals.phone = true;
        score += SIGNAL_WEIGHTS.phone;
    }

    const aDomain = a.website_domain || extractDomain(a.website);
    const bDomain = b.website_domain || extractDomain(b.website);
    if (aDomain && bDomain && aDomain === bDomain) {
        signals.website_domain = true;
        score += SIGNAL_WEIGHTS.website_domain;
    }

    const aName = a.name_normalized || normalizeName(a.name);
    const bName = b.name_normalized || normalizeName(b.name);
    if (aName && bName) {
        if (aName === bName) {
            signals.name_exact = true;
            score += SIGNAL_WEIGHTS.name_exact;
        } else {
            const sim = nameSimilarity(aName, bName);
            if (sim >= 0.85) {
                signals.name_fuzzy = Number(sim.toFixed(3));
                score += SIGNAL_WEIGHTS.name_fuzzy * sim;
            }
        }
    }

    if (a.city_id && b.city_id && a.city_id === b.city_id) {
        signals.same_city = true;
        score += SIGNAL_WEIGHTS.same_city;
    }

    if (a.postal_code && b.postal_code
        && String(a.postal_code).replace(/\s+/g, '').toLowerCase()
        === String(b.postal_code).replace(/\s+/g, '').toLowerCase()) {
        signals.postal_code = true;
        score += SIGNAL_WEIGHTS.postal_code;
    }

    const distance = haversineMetres(a.latitude, a.longitude, b.latitude, b.longitude);
    if (distance !== null && distance <= 75) {
        signals.coordinates = Math.round(distance);
        score += SIGNAL_WEIGHTS.coordinates;
    }

    const aAddr = a.address_line_1 ? normalizeName(a.address_line_1) : null;
    const bAddr = b.address_line_1 ? normalizeName(b.address_line_1) : null;
    const addressVerdict = compareAddresses(aAddr, bAddr);
    if (addressVerdict === ADDRESS_SAME) {
        signals.address = true;
        score += SIGNAL_WEIGHTS.address;
    }

    // A name match with nothing else is a chain, not a duplicate — "Starbucks" in two cities
    // must not merge. Require at least one identifying or location signal alongside it.
    const identifying = signals.phone || signals.website_domain || signals.coordinates || signals.address;
    if (!identifying && !signals.same_city) score = Math.min(score, 0.25);

    // ...and the inverse, which real data exposed and synthetic data could not.
    //
    // Location signals corroborate an identity; they cannot establish one. Two DIFFERENT
    // businesses in the same building routinely share an address, coordinates, postcode and
    // an institutional website domain — every doctor in a hospital, every firm in an office
    // tower, every unit in a mall. That combination scores
    //   domain .35 + coordinates .20 + address .20 + city .10 + postcode .10 = 0.95
    // and auto-merged them into one listing, with no name agreement whatsoever.
    //
    // Observed in a real Overture import of Chicago: 647 distinct businesses collapsed onto
    // nm.org, 171 onto uic.edu, 194 onto transitchicago.com.
    //
    // So an AUTO-MERGE now requires some agreement on the NAME. Without it the pair is capped
    // just below the auto bar and goes to review, where a human decides. That is the standing
    // rule of this module applied consistently: missing a duplicate is recoverable, a false
    // merge destroys a real listing.
    // Rounded BEFORE the guards below are applied.
    //
    // Floating point makes this necessary rather than tidy: 0.35 + 0.35 + 0.10 + 0.10 is
    // 0.8999999999999999, so a guard testing `score >= 0.90` does not fire — and then
    // toFixed(3) rounds the same value UP to 0.900 and the band says auto-merge. The guard
    // and the band must judge the same number, or a rule silently fails exactly at the
    // threshold it exists to defend.
    score = Number(Math.max(0, Math.min(1, score)).toFixed(3));

    const nameAgrees = Boolean(signals.name_exact || signals.name_fuzzy);

    // A GUARD FIRING IS EVIDENCE OF DIFFERENCE, NOT UNCERTAINTY.
    //
    // These guards originally demoted a pair to just below the auto bar, which lands it in the
    // REVIEW band — and a business with a pending candidate is noindex until someone rules on
    // it. So a rule that had correctly established "these are two different businesses" was
    // filed as "a human must decide", and both parties disappeared from the index waiting for
    // a decision nobody was ever going to make: 16,363 pairs accumulated from two cities, a
    // quarter of Boston, and the queue grows with every import.
    //
    // Held out of review deliberately, because the review queue is a scarce resource. Every
    // pair in it costs two pages their indexability, so it must contain only pairs a human
    // could genuinely rule either way.

    // Different street addresses are two different PLACES, and this is a directory of places.
    // Shared phone and domain do not make them one listing: a clinic's doctors, a chain's
    // branches and a landlord's units all share contact details by design. Measured on real
    // data, this was the dominant false flag — individual physicians matched against the
    // health centre whose switchboard they answer.
    //
    // The cost of being wrong here is a missed duplicate, which shows as two listings for one
    // business and is recoverable. The cost of the previous behaviour was 25% of a city
    // silently unindexable, which is not.
    if (addressVerdict === ADDRESS_DIFFERENT) {
        return { confidence: Number(score.toFixed(3)), signals, band: BAND_SEPARATE };
    }

    // No agreement on the name AND no address confirming they sit in the same place: nothing
    // actually ties these two records together except contact details that organisations
    // legitimately share.
    if (!nameAgrees && addressVerdict !== ADDRESS_SAME) {
        return { confidence: Number(score.toFixed(3)), signals, band: BAND_SEPARATE };
    }

    // Names disagree but the address is the SAME. This one is genuinely ambiguous — a business
    // that renamed, or two tenants of one building — so it stays below the auto bar and goes
    // to a human, which is what the review queue is for.
    if (!nameAgrees && score >= AUTO_MERGE_THRESHOLD) {
        score = AUTO_MERGE_THRESHOLD - 0.01;
    }

    // A DIFFERENT address is positive evidence of a different place, not merely a missing
    // signal — and the chain case is where that matters. Fourteen Farmer's Fridge kiosks
    // share a name and a domain; in one postcode that reached
    //   name .35 + domain .35 + city .10 + postcode .10 = 0.90
    // and collapsed fourteen locations into one listing. A directory needs one listing per
    // location, so two records that state different street addresses are held below the auto
    // bar however much else they share.
    //
    // Only applied when BOTH carry an address: one missing address is unknown, not different.
    // Retained for clarity: ADDRESS_DIFFERENT already returned SEPARATE above, so the chain
    // case this was written for — fourteen Farmer's Fridge kiosks sharing a name and a domain
    // — is now separated outright rather than queued. Kept as an assertion of that invariant.
    if (addressVerdict === ADDRESS_DIFFERENT) {
        return { confidence: Number(score.toFixed(3)), signals, band: BAND_SEPARATE };
    }

    const confidence = Number(score.toFixed(3));
    return { confidence, signals, band: bandFor(confidence) };
}

function bandFor(confidence) {
    if (confidence >= AUTO_MERGE_THRESHOLD) return BAND_AUTO;
    if (confidence >= REVIEW_THRESHOLD) return BAND_REVIEW;
    return BAND_SEPARATE;
}

// Cheap candidate retrieval: only rows that already share an indexed identifying key are
// ever scored. A full cross-join over 100M rows is not a thing we will ever do.
async function findCandidates(db, business, { limit = 25, transaction = null } = {}) {
    const or = [];
    if (business.phone_normalized) or.push({ phone_normalized: business.phone_normalized });
    if (business.website_domain) or.push({ website_domain: business.website_domain });
    if (business.name_normalized && business.city_id) {
        or.push({ name_normalized: business.name_normalized, city_id: business.city_id });
    }
    if (or.length === 0) return [];

    const where = { [Op.or]: or, status: { [Op.ne]: 'duplicate' } };
    if (business.id) where.id = { [Op.ne]: business.id };

    return db.DirectoryBusiness.findAll({ where, limit, transaction });
}

// Score a business against its candidates and persist anything worth a human decision.
// Returns the scored pairs; it never merges on its own — merging is an explicit admin action.
async function detectForBusiness(db, business, { transaction = null } = {}) {
    const candidates = await findCandidates(db, business, { transaction });
    const results = [];

    for (const candidate of candidates) {
        const scored = scorePair(business, candidate);
        if (scored.band === BAND_SEPARATE) continue;

        results.push({ candidate, ...scored });
        await db.DirectoryDuplicateCandidate.findOrCreate({
            where: { business_id: business.id, candidate_id: candidate.id },
            defaults: {
                business_id: business.id,
                candidate_id: candidate.id,
                confidence: scored.confidence,
                signals: scored.signals,
                status: 'pending',
            },
            transaction,
        });
    }
    return results;
}

module.exports = {
    SIGNAL_WEIGHTS,
    ADDRESS_SAME,
    ADDRESS_DIFFERENT,
    ADDRESS_UNKNOWN,
    houseNumber,
    directionOf,
    canonicalStreet,
    compareAddresses,
    AUTO_MERGE_THRESHOLD,
    REVIEW_THRESHOLD,
    BAND_AUTO,
    BAND_REVIEW,
    BAND_SEPARATE,
    nameSimilarity,
    haversineMetres,
    scorePair,
    bandFor,
    findCandidates,
    detectForBusiness,
};
