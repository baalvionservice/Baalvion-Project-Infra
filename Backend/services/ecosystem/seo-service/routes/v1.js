'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const config = require('../config/appConfig');
const { requireAuth, identify, allow } = require('../middleware/auth');
const { smallBody, parse, handle, uuidParam } = require('./http');
const sites = require('../service/sites');
const audits = require('../service/audits');
const issues = require('../service/issues');
const team = require('../service/team');
const search = require('../service/search');
const googleAuth = require('../google/auth');

const router = express.Router();
router.use(rateLimit({ windowMs: 60_000, limit: config.requestsPerMinute, standardHeaders: 'draft-7', legacyHeaders: false }));
router.use(requireAuth, identify);

router.param('siteId', uuidParam('Site'));
router.param('issueId', uuidParam('Issue'));
router.param('invitationId', uuidParam('Invitation'));

const everyone = allow('admin', 'member', 'viewer');
const workers = allow('admin', 'member');
const admins = allow('admin');

const text = (min, max) => z.string().trim().min(min).max(max);
const role = z.enum(['admin', 'member', 'viewer']);
const severity = z.enum(['critical', 'high', 'medium', 'low']);
const status = z.enum(['open', 'fixed', 'ignored']);
const gsc = z.union([z.literal(''), z.string().trim().regex(/^(sc-domain:[a-z0-9.-]+|https?:\/\/[^\s]+\/)$/i, 'Use sc-domain:example.com or the full address ending in /')]);
const ga4 = z.union([z.literal(''), z.string().trim().regex(/^\d{5,15}$/, 'The numeric property ID, not the G- code')]);
const siteFields = {
    name: text(2, 120), gscProperty: gsc, ga4PropertyId: ga4,
    maxPages: z.number().int().min(1).max(500), auditEveryDays: z.number().int().min(1).max(90).nullable(),
};
const schemas = {
    site: z.object({ ...siteFields, url: text(4, 300) }).partial({ gscProperty: true, ga4PropertyId: true, maxPages: true, auditEveryDays: true }).strict(),
    siteChange: z.object(siteFields).partial().strict().refine((c) => Object.keys(c).length > 0, 'Nothing to change'),
    issueQuery: z.object({
        siteId: z.string().uuid().optional(), status: status.optional(), severity: severity.optional(),
        mine: z.literal('1').optional(), page: z.coerce.number().int().min(1).max(10000).optional(),
    }),
    issueChange: z.object({ status: status.optional(), assigneeId: text(1, 128).nullable().optional(), comment: text(1, 4000).optional() })
        .strict().refine((c) => Object.keys(c).length > 0, 'Nothing to change'),
    invite: z.object({ email: z.string().trim().email().max(254), role }).strict(),
    accept: z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'This is not an invitation link') }).strict(),
    member: z.object({ role: role.optional(), active: z.boolean().optional() }).strict().refine((c) => Object.keys(c).length > 0, 'Nothing to change'),
    sync: z.object({ source: z.enum(['search', 'traffic', 'speed']), strategy: z.enum(['mobile', 'desktop']).default('mobile') }).strict(),
};

router.get('/me', handle((req) => req.me));

const links = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, keyGenerator: (req) => `invite:${req.me.userId}` });
router.post('/invitations/accept', links, smallBody, handle((req) => team.accept(parse(schemas.accept, req.body).token, req.me), 201));

router.get('/team', everyone, handle(async (req) => ({
    members: await team.members(), invitations: req.me.role === 'admin' ? await team.invitations() : [],
})));
router.post('/team/invitations', admins, smallBody, handle((req) => team.invite(parse(schemas.invite, req.body), req.me.userId), 201));
router.delete('/team/invitations/:invitationId', admins, handle((req) => team.cancel(req.params.invitationId)));
router.patch('/team/members/:userId', admins, smallBody, handle((req) => team.change(req.params.userId, parse(schemas.member, req.body), req.me.userId)));

router.get('/google', admins, handle(() => googleAuth.status()));

router.get('/sites', everyone, handle(() => sites.list()));
router.post('/sites', admins, smallBody, handle((req) => sites.create(parse(schemas.site, req.body)), 201));
router.get('/sites/:siteId', everyone, handle((req) => sites.get(req.params.siteId)));
router.patch('/sites/:siteId', admins, smallBody, handle((req) => sites.update(req.params.siteId, parse(schemas.siteChange, req.body))));
router.delete('/sites/:siteId', admins, handle((req) => sites.remove(req.params.siteId)));

router.get('/sites/:siteId/audits', everyone, handle((req) => audits.list(req.params.siteId)));
router.post('/sites/:siteId/audits', workers, handle((req) => audits.request(req.params.siteId, req.me.userId), 202));

router.get('/sites/:siteId/data', everyone, handle((req) => search.read(req.params.siteId)));
router.post('/sites/:siteId/sync', workers, smallBody, handle(async (req) => {
    const { source, strategy } = parse(schemas.sync, req.body);
    const id = req.params.siteId;
    if (source === 'search') await search.syncSearch(id);
    else if (source === 'traffic') await search.syncTraffic(id);
    else await search.syncSpeed(id, strategy);
    return search.read(id);
}));

router.get('/issues', everyone, handle((req) => {
    const { mine, ...query } = parse(schemas.issueQuery, req.query);
    return issues.list({ ...query, assigneeId: mine ? req.me.userId : undefined });
}));
router.get('/issues/:issueId', everyone, handle((req) => issues.get(req.params.issueId)));
router.patch('/issues/:issueId', workers, smallBody, handle((req) => issues.change(req.params.issueId, parse(schemas.issueChange, req.body), req.me.userId)));

module.exports = router;
