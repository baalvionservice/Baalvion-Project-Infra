/**
 * Editorial copy for city x category listing pages.
 *
 * WHAT THIS WILL AND WILL NOT WRITE
 *
 * Every sentence below is composed from a value this service just counted. There is no
 * language in here that asserts anything the database cannot substantiate — no "vibrant
 * dining scene", no "trusted local experts", no claim about quality, price or reputation.
 * That restraint is the entire design, for two reasons:
 *
 *   1. These pages describe REAL businesses. Inventing a characterisation of a company that
 *      never asked to be described is a misrepresentation of a real trading entity, and at
 *      40,000 pages it is a misrepresentation at scale.
 *   2. Spun prose across a location x category grid is precisely what Google's scaled-content
 *      guidance targets. Copy that says something checkable is the only kind worth generating.
 *
 * So the copy states composition, completeness and spread — facts a reader genuinely cannot
 * get by glancing at the grid, and which differ per category because the underlying data
 * differs. What it CANNOT do is make a thin page interesting; only owner-written descriptions
 * and real photography do that, and both arrive through the claim flow.
 *
 * `stats` is stored alongside so the prose can be re-checked against the numbers it asserts,
 * and regenerated when they move.
 */
const { Op } = require('sequelize');

/** Below this a "category composition" sentence says nothing useful, so it is omitted. */
const MIN_FOR_COMPOSITION = 40;
/** A share is only worth stating when it is not near-universal or near-absent. */
const NOTABLE_LOW = 5;
const NOTABLE_HIGH = 99;

function pct(n, total) {
    if (!total) return 0;
    return Math.round((n / total) * 100);
}

/** "a, b and c" — an Oxford-comma-free list, which is how the rest of the site reads. */
function humanList(items) {
    if (items.length === 0) return '';
    if (items.length === 1) return items[0];
    return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * Gathers every figure the copy is allowed to mention.
 *
 * One pass per fact, all scoped to the same city and category subtree, so the numbers in the
 * prose are guaranteed to be the numbers on the page.
 */
async function collectStats(db, { cityId, categoryIds, categoryId }) {
    const [row] = await db.sequelize.query(`
        SELECT
            COUNT(DISTINCT b.id)::int                                              AS total,
            COUNT(DISTINCT b.id) FILTER (WHERE b.phone IS NOT NULL)::int           AS with_phone,
            COUNT(DISTINCT b.id) FILTER (WHERE b.website IS NOT NULL)::int         AS with_website,
            COUNT(DISTINCT b.id) FILTER (WHERE b.address_line_1 IS NOT NULL)::int  AS with_address,
            -- 5-digit ZIP: 35% of records carry ZIP+4, and 60612 / 60612-2853 are the same
            -- neighbourhood. Grouping on the raw value would fragment one area into dozens.
            COUNT(DISTINCT split_part(b.postal_code, '-', 1))
                FILTER (WHERE b.postal_code IS NOT NULL)::int                       AS postcodes
          FROM imperialpedia.directory_businesses b
          JOIN imperialpedia.directory_business_categories bc ON bc.business_id = b.id
         WHERE b.status = 'active'
           AND b.city_id = :cityId
           AND bc.category_id IN (:categoryIds)
    `, {
        replacements: { cityId, categoryIds },
        type: db.Sequelize.QueryTypes.SELECT,
    });

    // Composition: which CHILD categories make this category up. Only meaningful for a root.
    const children = await db.sequelize.query(`
        SELECT c.name, COUNT(DISTINCT b.id)::int AS n
          FROM imperialpedia.directory_categories c
          JOIN imperialpedia.directory_business_categories bc ON bc.category_id = c.id
          JOIN imperialpedia.directory_businesses b ON b.id = bc.business_id
         WHERE c.parent_id = :categoryId
           AND b.status = 'active'
           AND b.city_id = :cityId
         GROUP BY c.name
        HAVING COUNT(DISTINCT b.id) > 0
         ORDER BY n DESC
         LIMIT 4
    `, {
        replacements: { cityId, categoryId },
        type: db.Sequelize.QueryTypes.SELECT,
    });

    return { ...row, children };
}

/**
 * Composes the copy.
 *
 * Sentences are appended only when the figure behind them clears a threshold, so a sparse
 * category produces a short honest paragraph rather than a long one padded with zeros.
 */
function compose({ categoryName, cityName, regionName, stats }) {
    const { total, with_phone: withPhone, with_website: withWebsite, postcodes, children } = stats;
    if (!total) return null;

    const where = regionName ? `${cityName}, ${regionName}` : cityName;
    const sentences = [];

    // Most category names are plural count nouns ("Restaurants", "Dentists") and read
    // naturally after a number. Compound names are not — "1,009 arts & culture" is wrong —
    // so those take a neutral construction instead. A count of one is phrased around the
    // problem rather than singularised, because the taxonomy stores no singular forms.
    const countable = !categoryName.includes('&');
    sentences.push(
        total === 1
            ? `Imperialpedia lists one entry under ${categoryName} in ${where}.`
            : countable
                ? `Imperialpedia lists ${total.toLocaleString()} ${categoryName.toLowerCase()} in ${where}.`
                : `Imperialpedia lists ${total.toLocaleString()} entries under ${categoryName} in ${where}.`,
    );

    if (total >= MIN_FOR_COMPOSITION && children.length >= 2) {
        const parts = children.map((c) => `${c.n.toLocaleString()} ${c.name.toLowerCase()}`);
        sentences.push(`These include ${humanList(parts)}.`);
    }

    // Contact completeness, stated only when it is genuinely informative. A category where
    // 100% list a phone number tells the reader nothing; one where 62% do is worth knowing
    // before they start clicking.
    const phonePct = pct(withPhone, total);
    const sitePct = pct(withWebsite, total);
    const contactBits = [];
    if (phonePct > NOTABLE_LOW && phonePct < NOTABLE_HIGH) contactBits.push(`${phonePct}% publish a telephone number`);
    if (sitePct > NOTABLE_LOW && sitePct < NOTABLE_HIGH) contactBits.push(`${sitePct}% list a website`);
    if (contactBits.length) sentences.push(`${humanList(contactBits)}.`);

    if (postcodes >= 5) {
        sentences.push(`Listings are spread across ${postcodes} postcode areas.`);
    }

    return sentences.join(' ');
}

/** Builds (but does not save) the guide for one city x category. */
async function build(db, { city, category, region = null }) {
    const categoryService = require('./categoryService');
    const categoryIds = await categoryService.subtreeIds(db, category);
    if (!categoryIds.length) return null;

    const stats = await collectStats(db, {
        cityId: city.id, categoryIds, categoryId: category.id,
    });
    const intro = compose({
        categoryName: category.name,
        cityName: city.name,
        regionName: region ? region.name : null,
        stats,
    });
    if (!intro) return null;
    return { intro, stats };
}

/**
 * Saves a generated guide.
 *
 * A row a person has edited is never overwritten. Regeneration exists to keep figures current,
 * not to undo someone's work.
 */
async function save(db, { cityId, categoryId, intro, stats }) {
    const existing = await db.DirectoryListingGuide.findOne({
        where: { city_id: cityId, category_id: categoryId },
    });
    if (existing && existing.source === 'edited') return { skipped: true, guide: existing };

    if (existing) {
        await existing.update({ intro, stats, generated_at: new Date() });
        return { updated: true, guide: existing };
    }
    const guide = await db.DirectoryListingGuide.create({
        city_id: cityId, category_id: categoryId, intro, stats,
        source: 'generated', status: 'published', generated_at: new Date(),
    });
    return { created: true, guide };
}

/** Reads the published guide for a listing page, or null. */
async function forListing(db, { cityId = null, categoryId = null } = {}) {
    if (!cityId || !categoryId) return null;
    return db.DirectoryListingGuide.findOne({
        where: { city_id: cityId, category_id: categoryId, status: 'published' },
        attributes: ['id', 'intro', 'stats', 'source', 'generated_at'],
    });
}

module.exports = {
    build, save, forListing, compose, collectStats,
    MIN_FOR_COMPOSITION,
};
