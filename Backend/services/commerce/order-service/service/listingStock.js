'use strict';
// Stock of marketplace listings. The count lives on the product, and on the option (size / colour)
// when the seller set options. It goes down when an order is placed and comes back if the order is
// cancelled. Every change is one conditional UPDATE, so two buyers cannot take the same last item.
const { QueryTypes } = require('sequelize');
const { sequelize } = require('../models');
const { AppError } = require('../utils/errors');

const OPTION_STOCK = "(attribute_values->0->>'stock')";

const run = (t, sql, replacements) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT, transaction: t });

async function take(t, storeId, items) {
    for (const i of items) {
        const label = i.variantName ? `${i.name} (${i.variantName})` : i.name;
        const soldOut = () => new AppError('OUT_OF_STOCK', `Not enough left of ${label}`, 409);
        const option = await run(t, `SELECT ${OPTION_STOCK} AS stock FROM commerce.commerce_product_variants WHERE id = :variantId FOR UPDATE`, { variantId: i.variantId });
        if (option[0] && option[0].stock !== null) {
            const done = await run(t, `UPDATE commerce.commerce_product_variants
                SET attribute_values = jsonb_set(attribute_values, '{0,stock}', to_jsonb(${OPTION_STOCK}::int - :quantity)), updated_at = now()
                WHERE id = :variantId AND ${OPTION_STOCK}::int >= :quantity RETURNING id`, { variantId: i.variantId, quantity: i.quantity });
            if (!done.length) throw soldOut();
        }
        const [product] = await run(t, 'SELECT track_inventory FROM commerce.commerce_products WHERE id = :productId AND store_id = :storeId FOR UPDATE', { productId: i.productId, storeId });
        if (!product || !product.track_inventory) continue;
        const done = await run(t, `UPDATE commerce.commerce_products SET stock_quantity = stock_quantity - :quantity, updated_at = now()
            WHERE id = :productId AND stock_quantity >= :quantity RETURNING id`, { productId: i.productId, quantity: i.quantity });
        if (!done.length) throw soldOut();
    }
}

async function giveBack(t, storeId, items) {
    for (const i of items) {
        if (i.variantId) {
            await run(t, `UPDATE commerce.commerce_product_variants
                SET attribute_values = jsonb_set(attribute_values, '{0,stock}', to_jsonb(${OPTION_STOCK}::int + :quantity)), updated_at = now()
                WHERE id = :variantId AND ${OPTION_STOCK} IS NOT NULL RETURNING id`, { variantId: i.variantId, quantity: i.quantity });
        }
        if (i.productId) {
            await run(t, `UPDATE commerce.commerce_products SET stock_quantity = stock_quantity + :quantity, updated_at = now()
                WHERE id = :productId AND store_id = :storeId AND track_inventory RETURNING id`, { productId: i.productId, storeId, quantity: i.quantity });
        }
    }
}

module.exports = { take, giveBack };
