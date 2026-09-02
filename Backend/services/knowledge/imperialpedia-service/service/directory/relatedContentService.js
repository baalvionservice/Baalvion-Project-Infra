'use strict';

const { Op } = require('sequelize');

// Links from directory pages to the existing article platform.
//
// The two systems strengthen each other when the link is real: a city's restaurant listings
// next to a genuine guide is useful to a reader and gives the article an internal link from a
// topically related page. It becomes a liability the moment the relationship is invented —
// a "related guide" that is not related is a low-quality signal on both pages, and on a
// property carrying AdSense that is a risk taken for nothing.
//
// So this module only ever returns a match it can justify from data:
//
//   * the article is PUBLISHED (drafts and archived posts are not public URLs)
//   * the article is NOT premium (a paywalled destination is a bad public internal link)
//   * its stored `category` or one of its `tags` genuinely corresponds to the directory
//     category being viewed
//
// If nothing matches, it returns an empty array. There is no fallback to "recent articles"
// and no similarity guess — an empty related-content block is correct, and the caller simply
// renders nothing. Article URLs are read, never written: this module does not touch the
// article system's own routing, slugs or content in any way.

const DEFAULT_LIMIT = 4;

/** Normalises a label for comparison — the same shape on both sides, nothing clever. */
function normalizeLabel(value) {
    return String(value || '').trim().toLowerCase().replace(/[\s_-]+/g, ' ');
}

/**
 * Articles genuinely related to a directory category.
 *
 * Matching is on the category's own name and slug against the article's stored category or
 * tags. Deliberately narrow: a broad text search over titles would produce plausible-looking
 * but arbitrary pairings, which is exactly the fake relationship this module exists to avoid.
 */
async function articlesForCategory(db, category, { limit = DEFAULT_LIMIT } = {}) {
    if (!db.Article || !category) return [];

    const label = normalizeLabel(category.name);
    if (!label) return [];

    try {
        return await queryArticles(db, category, limit);
    } catch (err) {
        // Related articles are an ENHANCEMENT to a directory page, never a dependency of it.
        // The article platform is a separate system with its own schema and lifecycle, so a
        // failure there — an unavailable table, a migration mid-flight — must degrade to "no
        // related articles" rather than 500 a page that is otherwise complete and correct.
        // Logged once per failure so the degradation is visible rather than silent.
        console.warn('[directory] related-article lookup unavailable:', err.message);
        return [];
    }
}

async function queryArticles(db, category, limit) {
    // Tags are JSONB: compared as text so a tag list can be matched without assuming a shape.
    const rows = await db.Article.findAll({
        where: {
            status: 'published',
            is_premium: false,
            [Op.or]: [
                { category: { [Op.iLike]: category.name } },
                { category: { [Op.iLike]: category.slug } },
                db.sequelize.where(
                    db.sequelize.cast(db.sequelize.col('tags'), 'text'),
                    { [Op.iLike]: `%"${category.name}"%` },
                ),
            ],
        },
        attributes: ['id', 'title', 'slug', 'summary', 'published_at'],
        order: [['published_at', 'DESC']],
        limit: Math.min(Math.max(Number(limit) || DEFAULT_LIMIT, 1), 12),
    });

    return rows.map((a) => ({
        id: a.id,
        title: a.title,
        slug: a.slug,
        summary: a.summary || null,
        published_at: a.published_at,
        // A path on the ARTICLE site, not the directory. Existing article URLs are canonical
        // and untouched — this only points at them.
        href: `/${a.slug}`,
    }));
}

module.exports = { DEFAULT_LIMIT, normalizeLabel, articlesForCategory };
