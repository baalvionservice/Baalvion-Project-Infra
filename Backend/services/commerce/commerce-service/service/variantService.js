'use strict';
const { randomUUID } = require('crypto');
const { CommerceProduct, CommerceProductVariant, CommerceProductPricing } = require('../models');
const { AppError } = require('../utils/errors');
const cache = require('./cacheService');
const { assertStoreCurrency } = require('./usdStore');

async function listVariants(storeId, productId) {
    const product = await CommerceProduct.findOne({ where: { id: productId, storeId } });
    if (!product) throw new AppError('NOT_FOUND', 'Product not found', 404);
    return CommerceProductVariant.findAll({ where: { productId }, order: [['sortOrder', 'ASC']] });
}

async function createVariant(storeId, productId, body) {
    assertStoreCurrency(storeId, body.currencyCode);
    const product = await CommerceProduct.findOne({ where: { id: productId, storeId } });
    if (!product) throw new AppError('NOT_FOUND', 'Product not found', 404);
    const existing = await CommerceProductVariant.findOne({ where: { sku: body.sku } });
    if (existing) throw new AppError('CONFLICT', 'SKU already exists', 409);
    const variant = await CommerceProductVariant.create({ ...body, productId });
    await cache.del(cache.keys.product(productId));
    return variant.toJSON();
}

async function updateVariant(storeId, productId, variantId, body) {
    assertStoreCurrency(storeId, body.currencyCode);
    const product = await CommerceProduct.findOne({ where: { id: productId, storeId } });
    if (!product) throw new AppError('NOT_FOUND', 'Product not found', 404);
    const variant = await CommerceProductVariant.findOne({ where: { id: variantId, productId } });
    if (!variant) throw new AppError('NOT_FOUND', 'Variant not found', 404);
    if (body.sku && body.sku !== variant.sku) {
        const skuExists = await CommerceProductVariant.findOne({ where: { sku: body.sku } });
        if (skuExists) throw new AppError('CONFLICT', 'SKU already exists', 409);
    }
    await variant.update(body);
    await cache.del(cache.keys.product(productId));
    return variant.toJSON();
}

async function deleteVariant(storeId, productId, variantId) {
    const variant = await CommerceProductVariant.findOne({ where: { id: variantId, productId } });
    if (!variant) throw new AppError('NOT_FOUND', 'Variant not found', 404);
    if (variant.isDefault) throw new AppError('FORBIDDEN', 'Cannot delete the default variant', 403);
    await variant.destroy();
    await cache.del(cache.keys.product(productId));
}

async function upsertPricing(storeId, productId, variantId, body) {
    assertStoreCurrency(storeId, body.currencyCode);
    // Explicit cross-store isolation boundary (mirrors listVariants/createVariant): never
    // create or mutate pricing for a product that does not belong to the addressed store.
    const product = await CommerceProduct.findOne({ where: { id: productId, storeId } });
    if (!product) throw new AppError('NOT_FOUND', 'Product not found', 404);
    const [pricing, created] = await CommerceProductPricing.findOrCreate({
        where: { productId, variantId: variantId || null, storeId },
        defaults: { ...body, productId, variantId: variantId || null, storeId },
    });
    if (!created) await pricing.update(body);

    // The price a buyer sees and is charged lives on the variant (the storefront and order-service
    // read variant.price; a product-level pricing row is never consulted). So an ordinary price (no
    // schedule) is written there too, otherwise a listing priced from the seller screen shows 0.
    const scheduled = !!(body.startsAt || body.endsAt);
    if (!scheduled && body.isActive !== false && body.price !== undefined) {
        const target = variantId
            ? { id: variantId, productId }
            : { productId, isDefault: true };
        const patch = { price: body.price, currencyCode: body.currencyCode };
        if (body.compareAtPrice !== undefined) patch.compareAtPrice = body.compareAtPrice;
        await CommerceProductVariant.update(patch, { where: target });
    }
    await cache.del(cache.keys.product(productId));
    return pricing.toJSON();
}

// Replaces the sizes and colours of a listing. The default variant carries the listing price; while
// options exist it is switched off so a buyer has to pick one. Removed options are switched off,
// not deleted, because past orders point at them.
async function saveOptions(storeId, productId, { options }) {
    const product = await CommerceProduct.findOne({ where: { id: productId, storeId } });
    if (!product) throw new AppError('NOT_FOUND', 'Product not found', 404);
    await CommerceProduct.sequelize.transaction(async (t) => {
        const all = await CommerceProductVariant.findAll({ where: { productId }, transaction: t, lock: t.LOCK.UPDATE });
        let base = all.find((v) => v.isDefault);
        if (!base) base = await CommerceProductVariant.create({ productId, sku: `${productId}-DEFAULT`, isDefault: true, currencyCode: 'USD', price: 0 }, { transaction: t });
        const existing = all.filter((v) => !v.isDefault);
        const keyOf = (size, colour) => `${size || ''}|${colour || ''}`.toLowerCase();
        const kept = new Set();
        for (const [index, o] of options.entries()) {
            const match = existing.find((v) => keyOf(v.attributeValues?.[0]?.size, v.attributeValues?.[0]?.colour) === keyOf(o.size, o.colour));
            const fields = {
                name: [o.size, o.colour].filter(Boolean).join(' / '),
                attributeValues: [{ size: o.size, colour: o.colour, stock: o.stock, ownPrice: o.price ?? null }],
                price: o.price ?? base.price, currencyCode: base.currencyCode, isActive: true, sortOrder: index + 1,
            };
            if (match) { await match.update(fields, { transaction: t }); kept.add(match.id); }
            else {
                const made = await CommerceProductVariant.create({ ...fields, productId, isDefault: false, sku: `${productId}-${randomUUID().slice(0, 8)}` }, { transaction: t });
                kept.add(made.id);
            }
        }
        for (const v of existing) if (!kept.has(v.id)) await v.update({ isActive: false }, { transaction: t });
        await base.update({ isActive: options.length === 0 }, { transaction: t });
        if (options.length) await product.update({ stockQuantity: options.reduce((n, o) => n + o.stock, 0) }, { transaction: t });
    });
    await cache.del(cache.keys.product(productId));
    return CommerceProductVariant.findAll({ where: { productId }, order: [['sortOrder', 'ASC']] });
}

module.exports = { saveOptions, listVariants, createVariant, updateVariant, deleteVariant, upsertPricing };
