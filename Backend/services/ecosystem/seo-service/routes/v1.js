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
const overview = require('../service/overview');
const report = require('../service/report');
const research = require('../service/research');
const workspaces = require('../service/workspaces');
const leads = require('../service/leads');
const billing = require('../service/billing');
const customers = require('../service/customers');
const emails = require('../service/emails');
const apiKeys = require('../service/apiKeys');
const clients = require('../service/clients');
const actions = require('../service/actions');
const opportunities = require('../service/opportunities');
const googleAuth = require('../google/auth');
const { forbidden } = require('../utils/errors');

const router = express.Router();
// Behind the gateway everyone arrives from one address, so the address limit is only a ceiling
// against floods; each account then has its own.
const perMinute = (limit, key) => rateLimit({ windowMs: 60_000, limit, standardHeaders: 'draft-7', legacyHeaders: false, ...(key ? { keyGenerator: key } : {}) });
router.use(perMinute(() => config.requestsPerMinute * 20));
router.use(requireAuth);
router.use(perMinute(() => config.requestsPerMinute, (req) => `user:${req.auth.userId}`));
router.use(identify);

router.param('siteId', uuidParam('Site'));
router.param('issueId', uuidParam('Issue'));
router.param('invitationId', uuidParam('Invitation'));
router.param('leadId', uuidParam('Enquiry'));
router.param('orderId', uuidParam('Payment'));
router.param('keyId', uuidParam('Key'));
router.param('actionId', uuidParam('Action'));

const everyone = allow('admin', 'member', 'viewer');
const workers = allow('admin', 'member');
const admins = allow('admin');
const company = (req, res, next) => (req.me.workspace?.internal ? next() : next(forbidden()));

const text = (min, max) => z.string().trim().min(min).max(max);
const role = z.enum(['admin', 'member', 'viewer', 'client']);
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
        siteId: z.string().uuid().optional(), status: status.optional(), severity: severity.optional(), checkId: z.string().regex(/^[a-z0-9-]{3,80}$/).optional(),
        mine: z.literal('1').optional(), page: z.coerce.number().int().min(1).max(10000).optional(),
    }),
    issueChange: z.object({ status: status.optional(), assigneeId: text(1, 128).nullable().optional(), comment: text(1, 4000).optional() })
        .strict().refine((c) => Object.keys(c).length > 0, 'Nothing to change'),
    invite: z.object({ email: z.string().trim().email().max(254), role, siteIds: z.array(z.string().uuid()).max(100).optional() }).strict(),
    clientSites: z.object({ siteIds: z.array(z.string().uuid()).max(100) }).strict(),
    accept: z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'This is not an invitation link') }).strict(),
    member: z.object({ role: role.optional(), active: z.boolean().optional() }).strict().refine((c) => Object.keys(c).length > 0, 'Nothing to change'),
    form: z.object({
        brandName: z.union([z.literal(''), text(2, 80)]).optional(),
        brandColor: z.union([z.literal(''), z.string().regex(/^#[0-9a-f]{6}$/, 'Use a colour such as #4f3fd6')]).optional(),
    }).strict(),
    paypalReturn: z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/) }).strict(),
    approve: z.object({ checkId: z.string().regex(/^[a-z0-9-]{3,80}$/) }).strict(),
    move: z.object({ status: z.enum(['done', 'dismissed']) }).strict(),
    key: z.object({ name: text(2, 60) }).strict(),
    mail: z.object({ alerts: z.boolean().optional(), monthly: z.boolean().optional() }).strict().refine((c) => Object.keys(c).length > 0, 'Nothing to change'),
    checkout: z.object({ plan: z.string().max(20), period: z.enum(['month', 'year']), provider: z.string().max(20) }).strict(),
    workspace: z.object({ name: text(2, 80) }).strict(),
    keywords: z.object({ keywords: z.array(z.string().trim().min(1).max(80)).min(1).max(100) }).strict(),
    keyword: z.object({ keyword: z.string().min(1).max(80) }).strict(),
    advice: z.object({ checkId: z.string().regex(/^[a-z0-9-]{3,80}$/) }).strict(),
    sync: z.object({ source: z.enum(['search', 'traffic', 'speed', 'bing']), strategy: z.enum(['mobile', 'desktop']).default('mobile') }).strict(),
};

router.get('/me', handle((req) => req.me));
router.post('/workspaces', smallBody, handle((req) => {
    if (!config.signup.open || config.adminOnly) throw forbidden('New workspaces are not open yet.');
    return workspaces.create(parse(schemas.workspace, req.body).name, req.me);
}, 201));

const links = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, keyGenerator: (req) => `invite:${req.me.userId}` });
router.post('/invitations/accept', links, smallBody, handle((req) => team.accept(parse(schemas.accept, req.body).token, req.me), 201));

router.put('/team/members/:userId/sites', admins, smallBody, handle((req) => team.setClientSites(req.params.userId, parse(schemas.clientSites, req.body).siteIds)));
router.get('/team', everyone, handle(async (req) => ({
    members: await team.members(), invitations: req.me.role === 'admin' ? await team.invitations() : [],
})));
router.post('/team/invitations', admins, smallBody, handle((req) => team.invite(parse(schemas.invite, req.body), req.me.userId), 201));
router.delete('/team/invitations/:invitationId', admins, handle((req) => team.cancel(req.params.invitationId)));
router.patch('/team/members/:userId', admins, smallBody, handle((req) => team.change(req.params.userId, parse(schemas.member, req.body), req.me.userId)));

router.get('/google', admins, company, handle(() => googleAuth.status()));

const buying = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, keyGenerator: (req) => `buy:${req.me.userId}` });
router.get('/me/emails', everyone, handle(async (req) => ({ ...(await emails.preferences(req.me.userId)), sending: emails.ready() })));
router.patch('/me/emails', everyone, smallBody, handle(async (req) => ({ ...(await emails.choose(req.me.userId, parse(schemas.mail, req.body))), sending: emails.ready() })));

router.post('/billing/paypal-return', admins, buying, smallBody, handle((req) => billing.paypalReturn(parse(schemas.paypalReturn, req.body).token), 200));

router.get('/api-keys', admins, handle(() => apiKeys.list()));
router.post('/api-keys', admins, smallBody, handle((req) => apiKeys.create(parse(schemas.key, req.body).name, req.me.userId), 201));
router.delete('/api-keys/:keyId', admins, handle((req) => apiKeys.revoke(req.params.keyId)));

router.get('/billing', everyone, handle(() => billing.overview()));
router.post('/billing/checkout', admins, buying, smallBody, handle((req) => billing.checkout(parse(schemas.checkout, req.body), req.me), 201));

// The company's view of its customers. Money goes back only on a platform operator's order.
const operator = (req, res, next) => (req.auth.roles.some((r) => config.operatorRoles.includes(r)) ? next() : next(forbidden()));
router.get('/customers', admins, company, handle(() => customers.list()));
router.post('/customers/payments/:orderId/refund', admins, company, operator, handle((req) => customers.refund(req.params.orderId, req.me.userId)));

// Enquiries hold strangers' email addresses, so viewers do not see them.
router.get('/leads', workers, handle(async () => ({ form: await leads.settings(), items: await leads.list() })));
router.patch('/leads/form', admins, smallBody, handle((req) => leads.change(parse(schemas.form, req.body))));
router.delete('/leads/:leadId', admins, handle((req) => leads.remove(req.params.leadId)));

router.get('/sites', everyone, handle(() => sites.list()));
router.post('/sites', admins, smallBody, handle((req) => sites.create(parse(schemas.site, req.body)), 201));
router.get('/sites/:siteId', everyone, handle((req) => sites.get(req.params.siteId)));
router.patch('/sites/:siteId', admins, smallBody, handle((req) => sites.update(req.params.siteId, parse(schemas.siteChange, req.body))));
router.post('/sites/:siteId/verify', admins, handle((req) => sites.verify(req.params.siteId)));
router.delete('/sites/:siteId', admins, handle((req) => sites.remove(req.params.siteId)));

router.get('/sites/:siteId/overview', everyone, handle((req) => overview.site(req.params.siteId)));

const seesReport = allow('admin', 'member', 'viewer', 'client');
router.get('/sites/:siteId/report', seesReport, handle(async (req) => {
    if (req.me.role === 'client') await clients.assigned(req.me.userId, req.params.siteId);
    return report.client(req.params.siteId);
}));
// The only things a client can reach: their websites and their reports.
router.get('/client/sites', allow('client'), handle((req) => clients.sites(req.me.userId)));

router.get('/sites/:siteId/opportunities', everyone, handle((req) => opportunities.forSite(req.params.siteId)));
router.get('/sites/:siteId/plan', everyone, handle((req) => actions.plan(req.params.siteId)));
router.post('/sites/:siteId/plan/approve', workers, smallBody, handle((req) => actions.approve(req.params.siteId, parse(schemas.approve, req.body).checkId, req.me.userId), 201));
router.patch('/actions/:actionId', workers, smallBody, handle((req) => actions.move(req.params.actionId, parse(schemas.move, req.body).status)));

router.get('/sites/:siteId/audits', everyone, handle((req) => audits.list(req.params.siteId)));
router.post('/sites/:siteId/audits', workers, handle((req) => audits.request(req.params.siteId, req.me.userId), 202));

router.get('/sites/:siteId/data', everyone, handle((req) => search.read(req.params.siteId)));
router.post('/sites/:siteId/sync', workers, smallBody, handle(async (req) => {
    const { source, strategy } = parse(schemas.sync, req.body);
    const id = req.params.siteId;
    if (source === 'search') await search.syncSearch(id);
    else if (source === 'traffic') await search.syncTraffic(id);
    else if (source === 'bing') await research.syncBing(id);
    else await search.syncSpeed(id, strategy);
    return search.read(id);
}));

router.get('/connections', admins, company, handle(async () => ({ google: googleAuth.status(), ...(await research.connections()) })));

router.get('/sites/:siteId/keywords', everyone, handle((req) => research.keywords(req.params.siteId)));
router.post('/sites/:siteId/keywords', workers, smallBody, handle((req) => research.addKeywords(req.params.siteId, parse(schemas.keywords, req.body).keywords), 201));
router.delete('/sites/:siteId/keywords', workers, smallBody, handle((req) => research.removeKeyword(req.params.siteId, parse(schemas.keyword, req.body).keyword)));
// These three spend money with DataForSEO, so only admins press them.
router.post('/sites/:siteId/keywords/volumes', admins, handle((req) => research.refreshVolumes(req.params.siteId)));
router.post('/sites/:siteId/backlinks', admins, handle(async (req) => { await research.refreshBacklinks(req.params.siteId); return research.read(req.params.siteId); }));
router.post('/sites/:siteId/competitors', admins, handle(async (req) => { await research.refreshCompetitors(req.params.siteId); return research.read(req.params.siteId); }));

router.get('/sites/:siteId/research', everyone, handle((req) => research.read(req.params.siteId)));
router.post('/sites/:siteId/advice', workers, smallBody, handle((req) => research.advice(req.params.siteId, parse(schemas.advice, req.body).checkId)));

router.get('/issues', everyone, handle((req) => {
    const { mine, ...query } = parse(schemas.issueQuery, req.query);
    return issues.list({ ...query, assigneeId: mine ? req.me.userId : undefined });
}));
router.get('/issues/:issueId', everyone, handle((req) => issues.get(req.params.issueId)));
router.patch('/issues/:issueId', workers, smallBody, handle((req) => issues.change(req.params.issueId, parse(schemas.issueChange, req.body), req.me.userId)));

module.exports = router;
