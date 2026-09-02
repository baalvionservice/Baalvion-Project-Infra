'use strict';

const { Op } = require('sequelize');
const { slugify } = require('./normalizationService');
const { generateUniqueSlug } = require('./slugService');

// Category tree maintenance. Categories are data — nothing here hardcodes a taxonomy.
//
// `path` and `depth` are denormalisations of the ancestor chain, recomputed whenever a node
// moves. They let a subtree query be an indexed prefix scan (`path LIKE 'restaurants/%'`)
// instead of a recursive CTE on every listing render.

const MAX_DEPTH = 10;

async function categorySlugExists(db, slug, { excludeId = null, transaction = null } = {}) {
    const where = { slug };
    if (excludeId) where.id = { [Op.ne]: excludeId };
    return (await db.DirectoryCategory.count({ where, transaction })) > 0;
}

// Category slugs are globally unique: a category can appear under many locations, so its URL
// segment cannot be scoped to a parent the way a region slug is scoped to a country.
async function generateCategorySlug(db, name, { excludeId = null, transaction = null } = {}) {
    return generateUniqueSlug(
        name,
        (candidate) => categorySlugExists(db, candidate, { excludeId, transaction }),
        { fallback: 'category' }
    );
}

function buildPath(parentPath, slug) {
    return parentPath ? `${parentPath}/${slug}` : slug;
}

async function createCategory(db, { name, parentId = null, description = null, icon = null, sortOrder = 0 }, { transaction = null } = {}) {
    let parent = null;
    if (parentId) {
        parent = await db.DirectoryCategory.findByPk(parentId, { transaction });
        if (!parent) throw new Error(`Parent category ${parentId} not found`);
        if (parent.depth + 1 > MAX_DEPTH) throw new Error(`Category nesting exceeds MAX_DEPTH (${MAX_DEPTH})`);
    }

    const slug = await generateCategorySlug(db, name, { transaction });
    return db.DirectoryCategory.create({
        name,
        slug,
        parent_id: parentId,
        description,
        icon,
        sort_order: sortOrder,
        depth: parent ? parent.depth + 1 : 0,
        path: buildPath(parent ? parent.path : '', slug),
    }, { transaction });
}

// Rewrites path/depth for a node and everything beneath it. Called after a move or rename.
async function rebuildSubtree(db, category, { transaction = null } = {}) {
    const children = await db.DirectoryCategory.findAll({
        where: { parent_id: category.id },
        transaction,
    });
    for (const child of children) {
        await child.update({
            depth: category.depth + 1,
            path: buildPath(category.path, child.slug),
        }, { transaction });
        await rebuildSubtree(db, child, { transaction });
    }
}

// Ancestors of a category, root-first — the breadcrumb trail. Derived from `path`, so it is
// one indexed query regardless of depth.
async function ancestorsOf(db, category, { transaction = null } = {}) {
    if (!category || !category.path) return [];
    const segments = category.path.split('/').filter(Boolean);
    segments.pop(); // drop self
    if (segments.length === 0) return [];
    const rows = await db.DirectoryCategory.findAll({
        where: { slug: { [Op.in]: segments } },
        transaction,
    });
    // Order by the path, not by whatever the DB returned.
    const bySlug = new Map(rows.map((r) => [r.slug, r]));
    return segments.map((s) => bySlug.get(s)).filter(Boolean);
}

// Whole subtree including self — used to count "businesses in Restaurants" across children.
async function subtreeIds(db, category, { transaction = null } = {}) {
    if (!category) return [];
    const rows = await db.DirectoryCategory.findAll({
        attributes: ['id'],
        where: {
            [Op.or]: [
                { id: category.id },
                { path: { [Op.like]: `${category.path}/%` } },
            ],
        },
        transaction,
    });
    return rows.map((r) => r.id);
}

// Top-level categories for the directory landing page.
async function rootCategories(db, { transaction = null } = {}) {
    return db.DirectoryCategory.scope('active').findAll({
        where: { parent_id: null },
        order: [['sort_order', 'ASC'], ['name', 'ASC']],
        transaction,
    });
}

module.exports = {
    MAX_DEPTH,
    slugify,
    generateCategorySlug,
    categorySlugExists,
    buildPath,
    createCategory,
    rebuildSubtree,
    ancestorsOf,
    subtreeIds,
    rootCategories,
};
