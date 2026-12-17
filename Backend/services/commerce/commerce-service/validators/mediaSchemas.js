'use strict';
const { z } = require('zod');

exports.updateMediaSchema = z.object({
    altText: z.string().max(500).optional().nullable(),
    variantId: z.string().guid().optional().nullable(),
    isFeatured: z.boolean().optional(),
}).refine((d) => Object.keys(d).length > 0, { message: 'No fields to update' });

exports.reorderMediaSchema = z.object({
    orderedIds: z.array(z.string().guid()).min(1).max(50),
});
