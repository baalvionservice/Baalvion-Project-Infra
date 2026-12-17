'use strict';
const { z } = require('zod');
const { withoutDefaults } = require('./withoutDefaults');

exports.createWarehouseSchema = z.object({
    name: z.string().min(1).max(200),
    code: z.string().min(1).max(50),
    address: z.string().max(500).optional(),
    city: z.string().max(100).optional(),
    countryCode: z.string().length(2),
    isDefault: z.boolean().default(false),
    metadata: z.record(z.string(), z.unknown()).default({}),
});

exports.updateWarehouseSchema = withoutDefaults(exports.createWarehouseSchema).partial();

exports.adjustStockSchema = z.object({
    sku: z.string().min(1).max(200),
    productId: z.string().guid(),
    variantId: z.string().guid().optional().nullable(),
    quantity: z.number().int().min(1),
    type: z.enum(['inbound', 'outbound', 'adjustment', 'transfer_in', 'transfer_out', 'return']),
    reference: z.string().max(200).optional(),
    notes: z.string().max(1000).optional(),
});

// Reservation/lock body. `variantId` is the stock key (== sku in this service); see reservationService.
exports.lockSchema = z.object({
    variantId: z.string().min(1).max(200),
    userId: z.union([z.string().min(1).max(128), z.number()]).optional().nullable(),
    quantity: z.number().int().min(1).default(1),
    warehouseId: z.string().guid().optional().nullable(),
    productId: z.string().guid().optional().nullable(),
});

exports.confirmLockSchema = z.object({
    orderId: z.string().guid(),
});

exports.bulkStockSchema = z.object({
    variantIds: z.array(z.string().min(1).max(200)).min(1).max(200),
});
