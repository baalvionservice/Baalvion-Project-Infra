'use strict';
const express = require('express');
const { z } = require('zod');
const { requireOperator } = require('../middleware/auth');
const { COUNTRIES, INDUSTRIES } = require('../domain/market');
const bookings = require('../service/bookings');
const { smallBody, parse, handle, uuidParam, me } = require('./http');

// Money arrives as text so that no digit is lost on the way in.
const amount = z.string().trim().regex(/^\d{1,10}(\.\d{1,2})?$/, 'Use a plain amount such as 2000 or 1999.50')
    .refine((a) => Number(a) > 0, 'Must be more than zero');
const date = z.string().regex(/^20\d{2}-\d{2}-\d{2}$/)
    .refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), 'Not a real date');

const schemas = {
    booking: z.object({
        businessName: z.string().trim().min(2).max(160),
        personName: z.string().trim().min(2).max(120),
        industry: z.enum(Object.keys(INDUSTRIES)),
        country: z.enum(Object.keys(COUNTRIES)),
        phone: z.string().trim().min(6).max(32),
        email: z.union([z.literal(''), z.string().trim().toLowerCase().email().max(254)]).optional(),
        note: z.string().trim().max(1000).optional(),
        agreed: z.literal(true),
    }).strict(),
    status: z.object({ status: z.enum(['new', 'contacted', 'closed']) }).strict(),
    advance: z.object({
        amount,
        currency: z.enum(['USD', 'INR', 'AED', 'SGD', 'GBP']),
        reference: z.string().trim().min(3).max(120),
        receivedOn: date,
    }).strict(),
};

/** Signed-in routes, for Baalvion staff. */
const office = express.Router();
office.param('bookingId', uuidParam('Booking'));
office.get('/platform/bookings', requireOperator, handle(() => bookings.list()));
office.post('/platform/bookings/:bookingId', requireOperator, smallBody,
    handle((req) => bookings.setStatus(me(req), req.params.bookingId, parse(schemas.status, req.body).status)));
office.post('/platform/bookings/:bookingId/advance', requireOperator, smallBody,
    handle((req) => bookings.recordAdvance(me(req), req.params.bookingId, parse(schemas.advance, req.body))));

const take = [smallBody, handle((req) => bookings.take(parse(schemas.booking, req.body)), 201)];

module.exports = { office, take };
