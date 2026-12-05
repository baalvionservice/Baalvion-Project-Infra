'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const { inRole } = require('../middleware/auth');
const { CHANNELS } = require('../domain/consent');
const connections = require('../service/connections');
const { smallBody, parse, handle, uuidParam, me } = require('./http');

const uuid = z.string().uuid();
const schemas = {
    source: z.object({
        name: z.string().trim().min(2).max(80),
        projectId: uuid.nullable(),
        consentText: z.string().trim().max(500),
        channels: z.array(z.enum(CHANNELS)).max(CHANNELS.length).transform((c) => [...new Set(c)]),
    }).strict(),
    active: z.object({ active: z.boolean() }).strict(),
};

/** Signed-in routes, for a business's owner and managers. */
const office = express.Router();
const managers = inRole('owner', 'manager');
const base = '/workspaces/:workspaceId/lead-sources';
office.param('sourceId', uuidParam('Lead source'));
office.get(base, managers, handle((req) => connections.list(req.workspace)));
office.post(base, managers, smallBody, handle((req) => connections.create(req.workspace, me(req), parse(schemas.source, req.body)), 201));
office.post(`${base}/:sourceId/active`, managers, smallBody,
    handle((req) => connections.setActive(req.workspace, me(req), req.params.sourceId, parse(schemas.active, req.body).active)));
office.post(`${base}/:sourceId/renew`, managers, handle((req) => connections.renew(req.workspace, me(req), req.params.sourceId)));

const limit = (max, keyGenerator) => rateLimit({ windowMs: 60 * 60_000, limit: max, standardHeaders: 'draft-7', legacyHeaders: false, keyGenerator, validate: false });
const visitor = (req) => String(req.get('x-visitor-address') || req.ip);
const perSender = limit(Number(process.env.ENQUIRIES_PER_SENDER_HOUR || 120), (req) => `${req.params.key}|${visitor(req)}`);
// Guessing at addresses is slowed whatever key is tried.
const perVisitor = limit(Number(process.env.ENQUIRIES_PER_VISITOR_HOUR || 600), visitor);

/** Reached without an account; the long key in the address is what lets an enquiry in. */
const open = express.Router();
open.get('/:key', perVisitor, perSender, handle((req) => connections.describe(req.params.key)));
open.post('/:key', perVisitor, perSender, express.json({ limit: '16kb' }), express.urlencoded({ extended: false, limit: '16kb' }),
    handle((req) => connections.receive(req.params.key, req.body), 201));

module.exports = { office, open };
