'use strict';

// Maintains the `business_count` rollups the whole SEO layer reads.
//
// Why rollups at all: indexability asks "does this page have enough listings?" for every
// country, region, city, locality and category in the sitemap. Answering that with a live
// COUNT(*) per row against a table built to hold a hundred million businesses is not a slow
// page — it is an outage. The counts are therefore maintained here and read everywhere else.
//
// Two properties this module guarantees:
//
//   1. Counts reflect only PUBLICLY VISIBLE listings — active, non-duplicate, and licensed
//      for public serving. A page whose count includes rows nobody may see would be judged
//      indexable on listings that never render, which is the definition of a thin page.
//
//   2. `listings_changed_at` moves ONLY when a count actually changes. That is what makes it
//      usable as a sitemap <lastmod>; bumping it on every pass would make every timestamp a
//      lie and get the whole sitemap's dates discounted.
//
// Everything runs as set-based SQL. There is no row-by-row loop and nothing is loaded into
// Node memory, so the cost is bounded by the database's own aggregation, not by table size.

/**
 * Counts only what the public can actually see.
 *
 * The licence join is the important half: a provider may permit storage but not public
 * serving, and those rows must not inflate a location's count. `primary_provider_id IS NULL`
 * is treated as visible because first-party and admin-created listings have no provider —
 * they are not unlicensed, they are simply ours.
 */
const PUBLIC_BUSINESS_PREDICATE = `
    b.status = 'active'
    AND b.duplicate_of_id IS NULL
    AND (
        b.primary_provider_id IS NULL
        OR EXISTS (
            SELECT 1 FROM imperialpedia.directory_providers p
             WHERE p.id = b.primary_provider_id
               AND p.can_display = true
               AND p.can_public_serve = true
        )
    )
`;

// One statement per geography level. Written as a single UPDATE ... FROM rather than a
// per-row update so a hundred thousand cities cost one query, not a hundred thousand.
//
// The `IS DISTINCT FROM` guard is what keeps `listings_changed_at` meaningful: rows whose
// count did not move are not written at all, so neither `updated_at` nor the lastmod moves.
function rollupSql(table, column) {
    return `
        UPDATE imperialpedia.${table} t
           SET business_count = COALESCE(s.n, 0),
               listings_changed_at = NOW(),
               updated_at = NOW()
          FROM (
                SELECT t2.id, counts.n
                  FROM imperialpedia.${table} t2
             LEFT JOIN (
                        SELECT b.${column} AS entity_id, COUNT(*) AS n
                          FROM imperialpedia.directory_businesses b
                         WHERE ${PUBLIC_BUSINESS_PREDICATE}
                           AND b.${column} IS NOT NULL
                      GROUP BY b.${column}
                       ) counts ON counts.entity_id = t2.id
               ) s
         WHERE s.id = t.id
           AND t.business_count IS DISTINCT FROM COALESCE(s.n, 0)
    `;
}

// Categories hang off the join table, and a business may carry several. A business counts
// once per category it is in — that is the correct number for "how many listings does this
// category page show", not a distinct-business count.
const CATEGORY_ROLLUP_SQL = `
    UPDATE imperialpedia.directory_categories t
       SET business_count = COALESCE(s.n, 0),
           listings_changed_at = NOW(),
           updated_at = NOW()
      FROM (
            SELECT c.id, counts.n
              FROM imperialpedia.directory_categories c
         LEFT JOIN (
                    SELECT bc.category_id AS entity_id, COUNT(DISTINCT b.id) AS n
                      FROM imperialpedia.directory_business_categories bc
                      JOIN imperialpedia.directory_businesses b ON b.id = bc.business_id
                     WHERE ${PUBLIC_BUSINESS_PREDICATE}
                  GROUP BY bc.category_id
                   ) counts ON counts.entity_id = c.id
           ) s
     WHERE s.id = t.id
       AND t.business_count IS DISTINCT FROM COALESCE(s.n, 0)
`;

const LEVELS = [
    ['countries', 'directory_countries', 'country_id'],
    ['regions', 'directory_regions', 'region_id'],
    ['cities', 'directory_cities', 'city_id'],
    ['localities', 'directory_localities', 'locality_id'],
];

/**
 * Recomputes every rollup. Returns how many rows actually changed per level, which is the
 * number worth alerting on — a scheduled pass that suddenly rewrites everything means
 * something upstream broke, and a pass that rewrites nothing is the normal, quiet case.
 */
async function recomputeAll(db, { transaction = null } = {}) {
    const changed = {};
    for (const [key, table, column] of LEVELS) {
        const [, meta] = await db.sequelize.query(rollupSql(table, column), { transaction });
        changed[key] = meta && typeof meta.rowCount === 'number' ? meta.rowCount : 0;
    }
    const [, meta] = await db.sequelize.query(CATEGORY_ROLLUP_SQL, { transaction });
    changed.categories = meta && typeof meta.rowCount === 'number' ? meta.rowCount : 0;
    return changed;
}

/** Single-level refresh, for callers that only touched one part of the tree. */
async function recomputeLevel(db, level, { transaction = null } = {}) {
    if (level === 'categories') {
        const [, meta] = await db.sequelize.query(CATEGORY_ROLLUP_SQL, { transaction });
        return meta && typeof meta.rowCount === 'number' ? meta.rowCount : 0;
    }
    const entry = LEVELS.find(([key]) => key === level);
    if (!entry) throw new Error(`Unknown rollup level "${level}"`);
    const [, meta] = await db.sequelize.query(rollupSql(entry[1], entry[2]), { transaction });
    return meta && typeof meta.rowCount === 'number' ? meta.rowCount : 0;
}

module.exports = {
    PUBLIC_BUSINESS_PREDICATE,
    LEVELS,
    recomputeAll,
    recomputeLevel,
};
