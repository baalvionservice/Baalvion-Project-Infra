'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const { inRole, requireOperator, isOperator } = require('../middleware/auth');
const { COUNTRIES, INDUSTRIES } = require('../domain/market');
const { forbidden } = require('../utils/errors');
const team = require('../service/team');
const invitations = require('../service/invitations');
const documents = require('../service/customerDocuments');
const { smallBody, parse, handle, uuidParam, me } = require('./http');

const router = express.Router();

router.param('customerId', uuidParam('Business'));
router.param('invitationId', uuidParam('Invitation'));
router.param('preparedId', uuidParam('Document'));
// Room for 100,000 characters of any script once escaped inside JSON.
const documentBody = express.json({ limit: '700kb' });

const text = (min, max) => z.string().trim().min(min).max(max);
const areas = z.array(text(2, 80)).min(1).max(30);
const industry = z.enum(Object.keys(INDUSTRIES));
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'This is not an invitation link');
const status = z.enum(['visited', 'interested', 'not_interested']);

const customerFields = {
    contactName: text(2, 120),
    contactPhone: z.string().trim().max(30).optional(),
    area: text(2, 80),
    notes: z.string().trim().max(2000).optional(),
    status: status.optional(),
    // An empty value clears the planned visit.
    nextVisitAt: z.string().datetime({ offset: true }).nullable().optional(),
};

const schemas = {
    preview: z.object({ token }).strict(),
    accept: z.object({ token, name: text(2, 120) }).strict(),
    customer: z.object({ ...customerFields, businessName: text(2, 120), industry, country: z.enum(Object.keys(COUNTRIES)) }).strict(),
    change: z.object({ ...customerFields, salespersonId: text(1, 128) }).partial().strict()
        .refine((c) => Object.keys(c).length > 0, 'Nothing to change'),
    query: z.object({ area: text(1, 80).optional(), status: z.enum(['visited', 'interested', 'not_interested', 'joined']).optional() }),
    document: z.object({ title: text(2, 120), format: z.enum(['text', 'table']), content: text(1, 100000) }).strict(),
    documentChange: z.object({
        title: text(2, 120), format: z.enum(['text', 'table']), content: text(1, 100000), revision: z.number().int().min(1),
    }).strict(),
    demo: z.object({ industry }).strict(),
    person: z.object({ name: text(2, 120), areas }).strict(),
    areas: z.object({ areas }).strict(),
    member: z.object({ role: z.enum(['owner', 'manager', 'sales']) }).strict(),
};

/** Platform staff, or someone on the sales team. */
const requireSeller = async (req, res, next) => {
    try {
        const operator = isOperator(req);
        if (!operator && !(await team.find(me(req)))) throw forbidden('Only the sales team can do that.');
        req.seller = { userId: me(req), isOperator: operator };
        return next();
    } catch (err) {
        return next(err);
    }
};

// Slows anyone trying link after link.
const links = rateLimit({
    windowMs: 60_000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false, keyGenerator: (req) => `invite:${req.auth.userId}`,
});

router.get('/me', handle(async (req) => ({ isOperator: isOperator(req), salesperson: await team.find(me(req)) })));

router.post('/invitations/preview', links, smallBody, handle((req) => invitations.preview(parse(schemas.preview, req.body).token)));
router.post('/invitations/accept', links, smallBody,
    handle((req) => {
        const { token: link, name } = parse(schemas.accept, req.body);
        return invitations.accept(link, { userId: me(req), name });
    }, 201));

router.get('/sales/options', requireSeller, handle(() => team.options()));
router.get('/sales/customers', requireSeller, handle((req) => team.customers.list(req.seller, parse(schemas.query, req.query))));
router.post('/sales/customers', requireSeller, smallBody,
    handle((req) => team.customers.create(req.seller, parse(schemas.customer, req.body)), 201));
router.patch('/sales/customers/:customerId', requireSeller, smallBody,
    handle((req) => team.customers.update(req.seller, req.params.customerId, parse(schemas.change, req.body))));
router.post('/sales/customers/:customerId/invitation', requireSeller,
    handle((req) => team.customers.invite(req.seller, req.params.customerId), 201));
const held = '/sales/customers/:customerId/documents';
router.get(held, requireSeller, handle((req) => documents.list(req.seller, req.params.customerId)));
router.get(`${held}/:preparedId`, requireSeller, handle((req) => documents.get(req.seller, req.params.customerId, req.params.preparedId)));
// The seller is checked before the large body is read.
router.post(held, requireSeller, documentBody,
    handle((req) => documents.save(req.seller, req.params.customerId, null, parse(schemas.document, req.body)), 201));
router.put(`${held}/:preparedId`, requireSeller, documentBody,
    handle((req) => documents.save(req.seller, req.params.customerId, req.params.preparedId, parse(schemas.documentChange, req.body))));
router.post(`${held}/:preparedId/remove`, requireSeller,
    handle((req) => documents.remove(req.seller, req.params.customerId, req.params.preparedId)));
router.post('/sales/demo', requireSeller, smallBody,
    handle((req) => team.demo(req.seller, parse(schemas.demo, req.body).industry), 201));

router.get('/platform/sales', requireOperator, handle(() => team.people.list()));
router.post('/platform/sales/invitations', requireOperator, smallBody,
    handle((req) => team.people.invite(me(req), parse(schemas.person, req.body)), 201));
router.post('/platform/sales/invitations/:invitationId/revoke', requireOperator,
    handle((req) => team.people.revoke(me(req), req.params.invitationId)));
router.put('/platform/sales/people/:userId/areas', requireOperator, smallBody,
    handle((req) => team.people.setAreas(me(req), req.params.userId, parse(schemas.areas, req.body).areas)));
router.post('/platform/sales/people/:userId/remove', requireOperator,
    handle((req) => team.people.remove(me(req), req.params.userId)));

const ws = '/workspaces/:workspaceId';

router.get(`${ws}/invitations`, inRole('owner'), handle((req) => invitations.memberInvites.list(req.workspace.id)));
router.post(`${ws}/invitations`, inRole('owner'), smallBody,
    handle((req) => invitations.memberInvites.create(req.workspace.id, me(req), parse(schemas.member, req.body)), 201));
router.post(`${ws}/invitations/:invitationId/revoke`, inRole('owner'),
    handle((req) => invitations.memberInvites.revoke(req.workspace.id, me(req), req.params.invitationId)));

module.exports = router;
