'use strict';
const { z } = require('zod');

const text = (min, max) => z.string().trim().min(min).max(max);
const price = z.coerce.number().min(1).max(1000000);

module.exports = {
    buySchema: z.object({
        quantity: z.coerce.number().int().min(1).max(10),
        name: text(2, 120),
        phone: z.string().trim().regex(/^\+?[0-9 ]{8,20}$/, 'enter a phone number'),
        method: z.enum(['upi', 'razorpay']),
    }),
    upiSchema: z.object({ reference: z.string().trim().regex(/^[A-Za-z0-9]{8,35}$/, 'enter the UPI reference (UTR) from your payment app') }),
    verifySchema: z.object({ paymentId: text(5, 64), signature: text(10, 200) }),
    typeSchema: z.object({ name: text(2, 80), price, quantity: z.coerce.number().int().min(1).max(100000) }),
    typePatchSchema: z.object({ name: text(2, 80), price, quantity: z.coerce.number().int().min(0).max(100000), active: z.boolean() }).partial(),
    checkInSchema: z.object({ code: z.string().trim().regex(/^HR-[A-Za-z0-9]{10}$/i, 'enter the code as printed, like HR-XXXXXXXXXX') }),
};
