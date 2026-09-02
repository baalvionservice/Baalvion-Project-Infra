'use strict';

const geographyAlias = require('./geographyAliasService');

// Deterministic, explainable data quality.
//
// This is NOT an "AI score". Every point is attributable to a named signal, the same input
// always produces the same number, and the reasons are stored alongside it — so when an admin
// asks "why is this listing not published?" the answer is a lookup, not a re-derivation
// against data that may since have changed.
//
// It is deliberately separate from `completeness_score`, which counts populated FIELDS.
// Quality also accounts for how a record RESOLVED and what may legally be done with it:
// a fully-populated business placed in the wrong city by a fuzzy match is not high quality,
// and a perfect record from an unlicensed provider is not publishable at all.

// Weights sum to 100. Chosen so that no single field can carry a record over the publication
// threshold on its own, and so the two structural signals — geography and category — together
// outweigh any amount of contact detail. A business with a phone number but no trustworthy
// location is worse than useless: it is wrong.
const SIGNALS = [
    { key: 'has_name', weight: 10, label: 'Business name present' },
    { key: 'geography_resolved', weight: 25, label: 'Location resolved to canonical geography' },
    { key: 'category_mapped', weight: 15, label: 'Mapped to a canonical category' },
    { key: 'has_address', weight: 15, label: 'Street address present' },
    { key: 'has_contact', weight: 15, label: 'Phone, email or website present' },
    { key: 'has_description', weight: 10, label: 'Description present' },
    { key: 'has_coordinates', weight: 5, label: 'Coordinates present' },
    { key: 'identity_settled', weight: 5, label: 'Not awaiting duplicate review' },
];

const MAX_SCORE = SIGNALS.reduce((sum, s) => sum + s.weight, 0);

// Reasons a record is BLOCKED regardless of score. These are not quality judgements — they
// are states in which publishing would be wrong whatever the data looks like.
const BLOCKERS = {
    NO_NAME: 'no_name',
    NO_GEOGRAPHY: 'no_geography',
    UNLICENSED: 'unlicensed',
    NOT_PUBLICLY_SERVABLE: 'not_publicly_servable',
    GEOGRAPHY_LOW_CONFIDENCE: 'geography_low_confidence',
    DUPLICATE_UNRESOLVED: 'duplicate_unresolved',
};

const present = (value) => value !== null && value !== undefined && String(value).trim() !== '';

/**
 * Scores one record.
 *
 * Takes an already-assembled view rather than reaching into the database, so it is pure and
 * testable: the same inputs always produce the same score and the same reasons.
 */
function score(input = {}) {
    const {
        fieldValues = {},
        geographyMethod = 'unresolved',
        countryId = null,
        categoryIds = [],
        permissions = null,
        duplicateBand = null,
    } = input;

    const met = {};
    met.has_name = present(fieldValues.name);
    // Country is the minimum real placement; a city is better but not required to be useful.
    met.geography_resolved = Boolean(countryId) && geographyMethod !== 'unresolved';
    met.category_mapped = Array.isArray(categoryIds) && categoryIds.length > 0;
    met.has_address = present(fieldValues.address_line_1);
    met.has_contact = present(fieldValues.phone) || present(fieldValues.email) || present(fieldValues.website);
    met.has_description = present(fieldValues.description) || present(fieldValues.short_description);
    met.has_coordinates = present(fieldValues.latitude) && present(fieldValues.longitude);
    // A record still in the duplicate review queue has an unsettled identity.
    met.identity_settled = duplicateBand !== 'review';

    const total = SIGNALS.reduce((sum, s) => sum + (met[s.key] ? s.weight : 0), 0);

    const blockers = [];
    if (!met.has_name) blockers.push(BLOCKERS.NO_NAME);
    if (!countryId) blockers.push(BLOCKERS.NO_GEOGRAPHY);
    // A guess about where a business is must not publish. This is the one place a "good"
    // score is overridden by HOW the value was obtained.
    if (!geographyAlias.isAutoPublishable(geographyMethod)) {
        blockers.push(BLOCKERS.GEOGRAPHY_LOW_CONFIDENCE);
    }
    if (duplicateBand === 'review') blockers.push(BLOCKERS.DUPLICATE_UNRESOLVED);
    if (permissions) {
        if (!permissions.canDisplay) blockers.push(BLOCKERS.UNLICENSED);
        else if (!permissions.canPublicServe) blockers.push(BLOCKERS.NOT_PUBLICLY_SERVABLE);
    }

    return {
        score: total,
        maxScore: MAX_SCORE,
        // Only the signals that were NOT met — the list of things to fix, rather than a
        // restatement of the whole rubric on every row.
        missing: SIGNALS.filter((s) => !met[s.key]).map((s) => s.key),
        met: Object.fromEntries(Object.entries(met).filter(([, v]) => v).map(([k]) => [k, true])),
        blockers,
        geographyMethod,
    };
}

/**
 * Decides the status an imported record should land in.
 *
 * Deliberately conservative: `active` — the only publicly visible state — is reached solely by
 * a record with no blockers AND a score at or above the threshold. Everything else lands in a
 * state a human can find, rather than being published and quietly wrong or dropped and
 * invisible.
 */
function publicationDecision(quality, { threshold = 50, autoPublish = true } = {}) {
    if (quality.blockers.length > 0) {
        // Licence blockers mean the record may be STORED but not served. Existing indexability
        // rules already enforce that at render time; the status keeps it out of listings too.
        const licenceBlocked = quality.blockers.some(
            (b) => b === BLOCKERS.UNLICENSED || b === BLOCKERS.NOT_PUBLICLY_SERVABLE,
        );
        return {
            status: 'draft',
            publishable: false,
            reason: licenceBlocked ? 'licence' : 'blocked',
            blockers: quality.blockers,
        };
    }
    if (quality.score < threshold) {
        return { status: 'draft', publishable: false, reason: 'below_quality_threshold', blockers: [] };
    }
    // Even a qualifying record only publishes when the run is configured to. A first import
    // from a new provider should land as draft so somebody can look before it goes live.
    return {
        status: autoPublish ? 'active' : 'draft',
        publishable: true,
        reason: autoPublish ? 'qualified' : 'awaiting_manual_publish',
        blockers: [],
    };
}

/** Rollup for the data-quality dashboard. Aggregated in SQL — never by scanning rows. */
async function providerQualitySummary(db, providerId) {
    const [rows] = await db.sequelize.query(`
        SELECT
            COUNT(*)::int                                                        AS total,
            COUNT(*) FILTER (WHERE b.status = 'active')::int                     AS active,
            COUNT(*) FILTER (WHERE b.status = 'draft')::int                      AS draft,
            COUNT(*) FILTER (WHERE b.city_id IS NOT NULL)::int                   AS with_city,
            COUNT(*) FILTER (WHERE b.geography_confidence IN ('exact','alias','coordinate','provider_mapping'))::int AS geography_confident,
            COUNT(*) FILTER (WHERE b.duplicate_of_id IS NOT NULL)::int           AS duplicates,
            COALESCE(ROUND(AVG(b.quality_score)::numeric, 1), 0)                 AS avg_quality,
            COALESCE(ROUND(AVG(b.completeness_score)::numeric, 1), 0)            AS avg_completeness
          FROM imperialpedia.directory_businesses b
         WHERE b.primary_provider_id = :providerId
    `, { replacements: { providerId }, type: db.Sequelize.QueryTypes.SELECT });
    return rows || {};
}

module.exports = {
    SIGNALS, MAX_SCORE, BLOCKERS,
    score, publicationDecision, providerQualitySummary,
};
