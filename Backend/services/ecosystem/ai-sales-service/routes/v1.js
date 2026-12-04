'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const config = require('../config/appConfig');
const { requireAuth, requireOperator, inRole, ownerOrOperator, UUID } = require('../middleware/auth');
const { CHANNELS } = require('../domain/consent');
const { FIELDS } = require('../domain/leadRow');
const workspaces = require('../service/workspaces');
const projects = require('../service/projects');
const leads = require('../service/leads');
const imports = require('../service/imports');
const outreach = require('../service/outreach');
const suppressions = require('../service/suppressions');
const { STAGES } = require('../domain/stages');
const { badRequest, notFound } = require('../utils/errors');

const router = express.Router();
const smallBody = express.json({ limit: '32kb' });
// A CSV travels inside JSON, where escaping makes it somewhat larger than the file.
const fileBody = express.json({ limit: config.limits.importMaxBytes * 2 });

// Postgres cannot store a null character. A UTF-16 spreadsheet export is full of them.
const hasNull = (value) => (typeof value === 'string'
    ? value.includes('\u0000')
    : value !== null && typeof value === 'object' && Object.values(value).some(hasNull));

function parse(schema, value) {
    if (hasNull(value)) throw badRequest('The text contains null characters. If this is a file, save it as "CSV UTF-8" and upload it again.');
    const result = schema.safeParse(value);
    if (result.success) return result.data;
    throw badRequest('Check the highlighted fields.', result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })));
}

const handle = (fn, status = 200) => async (req, res, next) => {
    try {
        res.status(status).json({ success: true, data: await fn(req) });
    } catch (err) {
        next(err);
    }
};

const uuidParam = (what) => (req, res, next, value) => (UUID.test(value) ? next() : next(notFound(what)));
router.param('leadId', uuidParam('Lead'));
router.param('importId', uuidParam('Import'));
router.param('attemptId', uuidParam('Contact attempt'));
router.param('suppressionId', uuidParam('Do-not-contact entry'));

const userId = z.string().trim().min(1).max(128);
const name = z.string().trim().min(2).max(120);

const schemas = {
    workspace: z.object({
        name, ownerUserId: userId,
        defaultCallingCode: z.string().regex(/^[1-9]\d{0,2}$/).optional(),
        isDemo: z.boolean().optional(),
    }).strict(),
    member: z.object({ userId, role: z.enum(['owner', 'manager', 'sales']) }).strict(),
    project: z.object({ name: z.string().trim().min(2).max(160) }).strict(),
    importFile: z.object({
        filename: z.string().trim().min(1).max(200),
        csv: z.string().min(1),
        projectId: z.string().regex(UUID).nullish(),
        mapping: z.object(Object.fromEntries(FIELDS.map((f) => [f, z.string().max(120).optional()]))).strict().optional(),
        dryRun: z.boolean().optional(),
    }).strict(),
    consent: z.object({
        channel: z.enum(CHANNELS),
        action: z.enum(['granted', 'withdrawn']),
        source: z.string().trim().min(2).max(200),
        evidence: z.string().trim().max(1000).optional(),
        capturedAt: z.string().datetime({ offset: true }).optional(),
    }).strict(),
    settings: z.object({
        timezone: z.string().max(64).optional(),
        contactStartMinute: z.number().int().min(540).max(1200).optional(),
        contactEndMinute: z.number().int().min(600).max(1260).optional(),
        contactDays: z.array(z.number().int().min(0).max(6)).min(1).max(7)
            .refine((d) => new Set(d).size === d.length, 'Each day once').optional(),
        maxAttempts: z.number().int().min(1).max(10).optional(),
        retryBaseMinutes: z.number().int().min(15).max(1440).optional(),
    }).strict().refine((s) => Object.keys(s).length > 0, 'Nothing to change'),
    leadUpdate: z.object({ timezone: z.string().max(64).nullable() }).strict(),
    channel: z.object({ channel: z.enum(CHANNELS) }).strict(),
    claim: z.object({ channel: z.enum(CHANNELS).optional() }).strict(),
    result: z.object({
        outcome: z.enum(['reached', 'no_answer', 'busy', 'failed', 'invalid_contact', 'opted_out']),
        note: z.string().trim().max(2000).optional(),
    }).strict(),
    move: z.object({
        from: z.enum(STAGES), to: z.enum(STAGES), reason: z.string().trim().min(2).max(300).optional(),
    }).strict(),
    duplicate: z.object({ decision: z.enum(['distinct', 'duplicate']) }).strict(),
    suppression: z.object({
        kind: z.enum(['phone', 'email']), value: z.string().trim().min(3).max(254), reason: z.string().trim().min(2).max(300),
    }).strict(),
    removal: z.object({ reason: z.string().trim().min(2).max(300) }).strict(),
    leadQuery: z.object({
        stage: z.enum(STAGES).optional(),
        review: z.enum(['pending']).optional(),
        search: z.string().trim().max(120).optional(),
        projectId: z.string().regex(UUID).optional(),
        page: z.coerce.number().int().min(1).max(100000).default(1),
        pageSize: z.coerce.number().int().min(1).max(config.limits.maxPageSize).default(config.limits.pageSize),
    }),
};

// Browsers arrive through the gateway and share its address, so the limit is per signed-in
// person. The address limit in front only counts failed requests, to slow token guessing.
const limit = (options) => rateLimit({ windowMs: 60_000, standardHeaders: 'draft-7', legacyHeaders: false, ...options });
router.use(limit({ limit: config.limits.requestsPerMinute * 20, skipSuccessfulRequests: true }));
router.use(requireAuth);
router.use(limit({ limit: config.limits.requestsPerMinute, keyGenerator: (req) => `user:${req.auth.userId}` }));

const me = (req) => String(req.auth.userId);

router.get('/workspaces', handle((req) => workspaces.listFor(me(req))));
router.post('/workspaces', requireOperator, smallBody,
    handle((req) => workspaces.create(me(req), parse(schemas.workspace, req.body)), 201));

const ws = '/workspaces/:workspaceId';

router.get(`${ws}/members`, inRole('owner'), handle((req) => workspaces.members(req.workspace.id)));
router.put(`${ws}/members`, ownerOrOperator, smallBody,
    handle((req) => workspaces.setMember(req.workspace.id, me(req), parse(schemas.member, req.body))));

router.get(`${ws}/projects`, inRole(), handle((req) => projects.list(req.workspace.id)));
router.post(`${ws}/projects`, inRole('owner', 'manager'), smallBody,
    handle((req) => projects.create(req.workspace.id, me(req), parse(schemas.project, req.body)), 201));

router.get(`${ws}/imports`, inRole('owner', 'manager'), handle((req) => imports.list(req.workspace.id)));
router.get(`${ws}/imports/:importId`, inRole('owner', 'manager'),
    handle((req) => imports.get(req.workspace.id, req.params.importId)));
// Membership is checked before the large body is read.
router.post(`${ws}/imports`, inRole('owner', 'manager'), fileBody,
    handle((req) => imports.run(req.workspace, me(req), parse(schemas.importFile, req.body))));

router.get(`${ws}/leads`, inRole(), handle((req) => leads.list(req.workspace.id, parse(schemas.leadQuery, req.query))));
router.get(`${ws}/leads/:leadId`, inRole(), handle((req) => leads.get(req.workspace.id, req.params.leadId)));
router.post(`${ws}/leads/:leadId/consents`, inRole(), smallBody, (req, res, next) => {
    // Anyone on the team can record an opt-out; recording agreement needs a manager.
    if (req.body?.action !== 'withdrawn' && req.workspace.role === 'sales') return inRole('owner', 'manager')(req, res, next);
    return next();
}, handle((req) => leads.recordConsent(req.workspace.id, me(req), req.params.leadId, parse(schemas.consent, req.body)), 201));

router.patch(`${ws}/settings`, inRole('owner'), smallBody,
    handle((req) => workspaces.updateSettings(req.workspace, me(req), parse(schemas.settings, req.body))));

router.patch(`${ws}/leads/:leadId`, inRole(), smallBody,
    handle((req) => leads.update(req.workspace.id, me(req), req.params.leadId, parse(schemas.leadUpdate, req.body))));
router.get(`${ws}/leads/:leadId/contactability`, inRole(),
    handle((req) => outreach.contactability(req.workspace, req.params.leadId, parse(schemas.channel, req.query).channel)));
router.post(`${ws}/leads/:leadId/stage`, inRole(), smallBody,
    handle((req) => outreach.move(req.workspace, me(req), req.params.leadId, parse(schemas.move, req.body))));
router.post(`${ws}/leads/:leadId/duplicate-review`, inRole('owner', 'manager'), smallBody,
    handle((req) => outreach.reviewDuplicate(req.workspace, me(req), req.params.leadId, parse(schemas.duplicate, req.body))));
router.post(`${ws}/leads/:leadId/recheck`, inRole('owner', 'manager'),
    handle((req) => outreach.recheck(req.workspace, me(req), req.params.leadId)));
router.post(`${ws}/leads/:leadId/queue`, inRole(), smallBody,
    handle((req) => outreach.enqueue(req.workspace, me(req), req.params.leadId, parse(schemas.channel, req.body))));

router.get(`${ws}/summary`, inRole(), handle((req) => outreach.summary(req.workspace.id)));
router.get(`${ws}/outreach/tasks`, inRole(), handle((req) => outreach.tasks(req.workspace.id)));
router.post(`${ws}/outreach/claim`, inRole(), smallBody,
    handle((req) => outreach.claim(req.workspace, me(req), parse(schemas.claim, req.body ?? {}))));
router.post(`${ws}/outreach/attempts/:attemptId/result`, inRole(), smallBody,
    handle((req) => outreach.report(req.workspace, me(req), req.params.attemptId, parse(schemas.result, req.body))));

// Anyone on the team can stop contact; only a manager can allow it again.
router.get(`${ws}/suppressions`, inRole(), handle((req) => suppressions.list(req.workspace.id)));
router.post(`${ws}/suppressions`, inRole(), smallBody,
    handle((req) => suppressions.add(req.workspace, me(req), parse(schemas.suppression, req.body)), 201));
router.post(`${ws}/suppressions/:suppressionId/remove`, inRole('owner', 'manager'), smallBody,
    handle((req) => suppressions.remove(req.workspace.id, me(req), req.params.suppressionId, parse(schemas.removal, req.body))));

router.get('/platform/suppressions', requireOperator, handle(() => suppressions.platform.list()));
router.post('/platform/suppressions', requireOperator, smallBody,
    handle((req) => suppressions.platform.add(me(req), parse(schemas.suppression, req.body)), 201));
router.post('/platform/suppressions/:suppressionId/remove', requireOperator, smallBody,
    handle((req) => suppressions.platform.remove(me(req), req.params.suppressionId, parse(schemas.removal, req.body))));

module.exports = router;
