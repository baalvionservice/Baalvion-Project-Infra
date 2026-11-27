'use strict';
/**
 * Creates the Amarisé Maison Avenue UK/AE/IN/SG stores next to the US store and copies the
 * US store's category tree into each. No products or collections. Safe to re-run.
 *
 * The store ids are fixed because the website is built against them: they must match
 * COUNTRIES_CONFIG in Frontend/amarisemaisonavenue.com/src/lib/mock-global-config.ts.
 *
 * countryCode is the ISO code used for RBAC scoping, so the UK store is GB.
 * This script does not register stores in RBAC; run provisionCommerceRbac.cjs afterwards.
 *
 * Run:  node scripts/seedAmariseCountryStores.js     (from the commerce-service directory,
 *       against the target environment's DB)
 */
const db = require('../models');
const { sequelize, CommerceStore, CommerceCategory } = db;

// Source of organizationId, createdBy and the category tree.
const US_STORE_ID = '8503a0f6-dab8-4bc5-ad3d-95e4414d0fc7';

const NEW_STORES = [
    { id: 'cc29c680-5525-4bf2-9f2c-257366f3938e', code: 'amarise-uk', countryLabel: 'United Kingdom', countryCode: 'GB', currencyCode: 'GBP', locale: 'en-GB', timezone: 'Europe/London', taxInclusive: true, defaultTaxRate: 20 },
    { id: 'ef0b7c01-5a4b-47e2-975d-bfc6456c44a9', code: 'amarise-ae', countryLabel: 'United Arab Emirates', countryCode: 'AE', currencyCode: 'AED', locale: 'ar-AE', timezone: 'Asia/Dubai', taxInclusive: true, defaultTaxRate: 5 },
    { id: '73e19cce-2841-4d22-9ed9-d9d46bd1af78', code: 'amarise-in', countryLabel: 'India', countryCode: 'IN', currencyCode: 'INR', locale: 'en-IN', timezone: 'Asia/Kolkata', taxInclusive: true, defaultTaxRate: 18 },
    { id: '6703b393-3215-4f0f-90e7-d509df5b173f', code: 'amarise-sg', countryLabel: 'Singapore', countryCode: 'SG', currencyCode: 'SGD', locale: 'en-SG', timezone: 'Asia/Singapore', taxInclusive: true, defaultTaxRate: 7 },
];

async function copyCategories(sourceRows, storeId) {
    const copies = new Map(); // source category id -> new category id
    // sourceRows are ordered by depth, so a parent is always copied before its children
    for (const src of sourceRows) {
        const [row] = await CommerceCategory.findOrCreate({
            where: { storeId, slug: src.slug },
            defaults: {
                storeId,
                slug: src.slug,
                parentId: src.parentId ? copies.get(src.parentId) : null,
                name: src.name,
                description: src.description,
                imageUrl: src.imageUrl,
                seoMetadata: src.seoMetadata,
                sortOrder: src.sortOrder,
                depth: src.depth,
                isActive: src.isActive,
            },
        });
        copies.set(src.id, row.id);
    }
}

async function run() {
    await sequelize.authenticate();

    const usStore = await CommerceStore.findByPk(US_STORE_ID);
    if (!usStore) {
        throw new Error(`US store ${US_STORE_ID} not found — refusing to guess organizationId/createdBy.`);
    }

    const usCategories = await CommerceCategory.findAll({
        where: { storeId: US_STORE_ID },
        order: [['depth', 'ASC'], ['sortOrder', 'ASC']],
    });
    if (!usCategories.length) console.warn('The US store has no categories; the new stores will have none.');

    for (const { countryLabel, ...s } of NEW_STORES) {
        const [store, wasCreated] = await CommerceStore.findOrCreate({
            where: { code: s.code },
            defaults: {
                ...s,
                organizationId: usStore.organizationId,
                createdBy: usStore.createdBy,
                name: `${usStore.name} — ${countryLabel}`,
                status: 'active',
            },
        });
        if (store.id !== s.id) {
            throw new Error(`Store ${s.code} exists with id ${store.id}, but the website expects ${s.id}.`);
        }
        console.log(`${wasCreated ? 'Created' : 'Already existed'}: ${store.name} (${store.id})`);
        await copyCategories(usCategories, store.id);
    }
}

run()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error(err);
        process.exit(1);
    });
