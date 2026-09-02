'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const relatedContent = require('../../service/directory/relatedContentService');

// Article links are the one place the directory reaches into the existing content platform,
// so the rule is asserted rather than assumed: a link is offered ONLY for a match that can be
// justified from the article's own stored category or tags. A plausible-looking but arbitrary
// pairing is worse than no link on both pages, and on a property carrying AdSense that is a
// risk taken for nothing.
//
// The db is stubbed here on purpose: what is under test is which articles get asked for and
// how the result is shaped, not whether Postgres can run the query.

function stubDb(rows, capture = {}) {
    return {
        Article: {
            findAll: async (options) => {
                Object.assign(capture, options);
                return rows;
            },
        },
        sequelize: {
            where: (...args) => ({ __where: args }),
            cast: (...args) => ({ __cast: args }),
            col: (name) => ({ __col: name }),
        },
    };
}

test('only published, non-premium articles are ever offered', async () => {
    const capture = {};
    await relatedContent.articlesForCategory(stubDb([], capture), { name: 'Restaurants', slug: 'restaurants' });
    assert.equal(capture.where.status, 'published');
    // A paywalled destination is a bad public internal link.
    assert.equal(capture.where.is_premium, false);
});

test('matching is on the category itself, never a broad text search', async () => {
    const { Op } = require('sequelize');
    const capture = {};
    await relatedContent.articlesForCategory(stubDb([], capture), { name: 'Restaurants', slug: 'restaurants' });

    const branches = capture.where[Op.or];
    assert.ok(Array.isArray(branches) && branches.length > 0, 'the category must constrain the query');

    // Every branch keys off the article's own category or tags. A branch on title or content
    // would be a similarity guess, which is exactly the fake relationship to avoid.
    const fields = branches.flatMap((b) => Object.keys(b));
    assert.ok(fields.every((f) => f === 'category' || f === '__where' || f === undefined),
        `unexpected match field(s): ${fields.join(', ')}`);
    assert.ok(!fields.includes('title'));
    assert.ok(!fields.includes('content'));

    const categoryBranch = branches.find((b) => b.category);
    assert.equal(categoryBranch.category[Op.iLike], 'Restaurants');
});

test('no match yields an empty list, with no fallback to recent articles', async () => {
    const result = await relatedContent.articlesForCategory(stubDb([]), { name: 'Restaurants', slug: 'restaurants' });
    assert.deepEqual(result, []);
});

test('a matched article is linked at its own existing URL, never rewritten', async () => {
    const rows = [{ id: 7, title: 'How to read a menu', slug: 'how-to-read-a-menu', summary: 'A guide.', published_at: '2026-01-01' }];
    const [article] = await relatedContent.articlesForCategory(stubDb(rows), { name: 'Restaurants', slug: 'restaurants' });
    assert.equal(article.href, '/how-to-read-a-menu');
    assert.equal(article.title, 'How to read a menu');
});

test('an unavailable article platform degrades to no links, not a broken page', async () => {
    const brokenDb = {
        Article: { findAll: async () => { throw new Error('relation "articles" does not exist'); } },
        sequelize: { where: () => ({}), cast: () => ({}), col: () => ({}) },
    };
    // Related articles enhance a directory page; they are never a dependency of it.
    const result = await relatedContent.articlesForCategory(brokenDb, { name: 'Restaurants', slug: 'restaurants' });
    assert.deepEqual(result, []);
});

test('a missing category or article model is handled without a query', async () => {
    assert.deepEqual(await relatedContent.articlesForCategory(stubDb([]), null), []);
    assert.deepEqual(await relatedContent.articlesForCategory({}, { name: 'X', slug: 'x' }), []);
});
