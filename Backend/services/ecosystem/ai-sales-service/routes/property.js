'use strict';
const express = require('express');
const { z } = require('zod');
const { inRole, UUID } = require('../middleware/auth');
const rules = require('../domain/property');
const config = require('../config/appConfig');
const inventory = require('../service/property/inventory');
const buyers = require('../service/property/buyers');
const deals = require('../service/property/deals');
const overview = require('../service/property/overview');
const followup = require('../service/property/followup');
const { notFound } = require('../utils/errors');
const { smallBody, parse, handle, uuidParam, me } = require('./http');

const router = express.Router();
for (const [param, what] of [['unitId', 'Home'], ['handoffId', 'Handover'], ['dealId', 'Booking'], ['requestId', 'Request'], ['projectId', 'Project'], ['leadId', 'Lead']]) {
    router.param(param, uuidParam(what));
}

const uuid = z.string().regex(UUID);
const day = z.string().regex(/^20\d{2}-\d{2}-\d{2}$/)
    .refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), 'Not a real date');
const money = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/).refine((v) => Number(v) > 0, 'Must be more than nothing');
const area = z.string().regex(/^\d{1,8}(\.\d{1,2})?$/).refine((v) => Number(v) > 0, 'Must be more than nothing');
const text = (max) => z.string().trim().max(max);
const required = (max) => z.string().trim().min(2).max(max);
const currency = z.enum(rules.CURRENCIES);
const home = z.object({
    code: z.string().trim().min(1).max(60), configuration: z.enum(Object.keys(rules.CONFIGURATIONS)),
    areaSqft: area.nullable(), price: money.nullable(), currency, floor: text(40), note: text(300),
}).strict();

const schemas = {
    details: z.object({
        city: text(80), locality: text(120), registrationNumber: text(80), possessionNote: text(200), description: text(1000),
    }).strict(),
    home,
    status: z.object({ status: z.enum(['available', 'sold', 'withdrawn']) }).strict(),
    approve: z.object({ unitIds: z.array(uuid).min(1).max(2000), approved: z.boolean() }).strict(),
    priceList: z.object({ csv: z.string().min(1), currency }).strict(),
    homes: z.object({ projectId: uuid.optional(), status: z.enum(['available', 'held', 'booked', 'sold', 'withdrawn']).optional() }),
    needs: z.object({
        configurations: z.array(z.enum(Object.keys(rules.CONFIGURATIONS))).max(9).transform((c) => [...new Set(c)]),
        budgetMin: money.nullable(), budgetMax: money.nullable(), currency, area: text(200),
        timeline: z.enum(rules.TIMELINES).nullable(), financing: z.enum(rules.FINANCING).nullable(),
        purpose: z.enum(rules.PURPOSES).nullable(), callback: text(200), nextStep: text(300), nextStepOn: day.nullable(),
    }).partial().strict().refine((v) => Object.keys(v).length > 0, 'Nothing to save'),
    handoff: z.object({ reason: required(500) }).strict(),
    outcome: z.object({ outcome: required(500) }).strict(),
    hold: z.object({ unitId: uuid, holdUntil: day }).strict(),
    money: z.object({
        agreedPrice: money.nullable(), tokenAmount: money.nullable(), tokenReference: text(120), tokenOn: day.nullable(),
    }).strict(),
    tick: z.object({ item: z.enum(rules.CHECKLIST), done: z.boolean() }).strict(),
    advance: z.object({ to: z.enum(rules.DEAL_STEPS) }).strict(),
    cancel: z.object({ reason: required(300) }).strict(),
    request: z.object({ kind: z.enum(rules.REQUEST_KINDS), detail: required(500), dueOn: day.nullable() }).strict(),
    resolution: z.object({ resolution: required(500) }).strict(),
};

const base = '/workspaces/:workspaceId/property';
const propertyOnly = (req, res, next) => (req.workspace.industry === 'real_estate' ? next() : next(notFound('Route')));
const anyone = [inRole(), propertyOnly];
const managers = [inRole('owner', 'manager'), propertyOnly];
const ws = (req) => req.workspace;
const fileBody = express.json({ limit: config.limits.importMaxBytes * 2 });
const wideBody = express.json({ limit: '128kb' });

router.get(`${base}/overview`, anyone, handle((req) => overview.overview(ws(req))));
router.get(`${base}/team`, managers, handle((req) => overview.team(ws(req))));
router.get(`${base}/sources`, anyone, handle((req) => overview.sources(ws(req))));

router.get(`${base}/projects`, anyone, handle((req) => inventory.projects(ws(req))));
router.put(`${base}/projects/:projectId`, managers, smallBody,
    handle((req) => inventory.describe(ws(req), me(req), req.params.projectId, parse(schemas.details, req.body))));
router.post(`${base}/projects/:projectId/homes`, managers, smallBody,
    handle((req) => inventory.add(ws(req), me(req), req.params.projectId, parse(schemas.home, req.body)), 201));
router.post(`${base}/projects/:projectId/price-list`, managers, fileBody,
    handle((req) => inventory.importList(ws(req), me(req), req.params.projectId, parse(schemas.priceList, req.body))));
router.get(`${base}/homes`, anyone, handle((req) => inventory.list(ws(req), parse(schemas.homes, req.query))));
router.post(`${base}/homes/approval`, managers, wideBody,
    handle((req) => inventory.approve(ws(req), me(req), parse(schemas.approve, req.body))));
router.put(`${base}/homes/:unitId`, managers, smallBody,
    handle((req) => inventory.change(ws(req), me(req), req.params.unitId, parse(schemas.home, req.body))));
router.post(`${base}/homes/:unitId/status`, managers, smallBody,
    handle((req) => inventory.setStatus(ws(req), me(req), req.params.unitId, parse(schemas.status, req.body).status)));

router.get(`${base}/priority`, anyone, handle((req) => buyers.priority(ws(req))));
router.get(`${base}/buyers/:leadId`, anyone, handle((req) => buyers.get(ws(req), req.params.leadId)));
router.put(`${base}/buyers/:leadId/needs`, anyone, smallBody,
    handle((req) => buyers.saveNeeds(ws(req), me(req), req.params.leadId, parse(schemas.needs, req.body))));
router.get(`${base}/buyers/:leadId/email`, anyone, handle((req) => followup.status(ws(req), req.params.leadId)));
router.post(`${base}/buyers/:leadId/email-homes`, anyone, handle((req) => followup.sendHomes(ws(req), me(req), req.params.leadId), 201));
router.post(`${base}/buyers/:leadId/handoffs`, anyone, smallBody,
    handle((req) => buyers.handoffs.open(ws(req), me(req), req.params.leadId, parse(schemas.handoff, req.body)), 201));
router.get(`${base}/handoffs`, anyone, handle((req) => buyers.handoffs.list(ws(req))));
router.post(`${base}/handoffs/:handoffId/take`, anyone, handle((req) => buyers.handoffs.take(ws(req), me(req), req.params.handoffId)));
router.post(`${base}/handoffs/:handoffId/done`, anyone, smallBody,
    handle((req) => buyers.handoffs.finish(ws(req), me(req), req.params.handoffId, parse(schemas.outcome, req.body))));

router.get(`${base}/bookings`, anyone, handle((req) => deals.list(ws(req))));
router.get(`${base}/bookings/:dealId`, anyone, handle((req) => deals.get(ws(req), req.params.dealId)));
router.get(`${base}/buyers/:leadId/bookings`, anyone, handle((req) => deals.list(ws(req), { leadId: req.params.leadId })));
router.post(`${base}/buyers/:leadId/bookings`, anyone, smallBody,
    handle((req) => deals.hold(ws(req), me(req), req.params.leadId, parse(schemas.hold, req.body)), 201));
router.put(`${base}/bookings/:dealId/money`, managers, smallBody,
    handle((req) => deals.money(ws(req), me(req), req.params.dealId, parse(schemas.money, req.body))));
router.post(`${base}/bookings/:dealId/checklist`, managers, smallBody,
    handle((req) => deals.tick(ws(req), me(req), req.params.dealId, parse(schemas.tick, req.body))));
router.post(`${base}/bookings/:dealId/advance`, managers, smallBody,
    handle((req) => deals.advance(ws(req), me(req), req.params.dealId, parse(schemas.advance, req.body))));
router.post(`${base}/bookings/:dealId/cancel`, managers, smallBody,
    handle((req) => deals.cancel(ws(req), me(req), req.params.dealId, parse(schemas.cancel, req.body))));

router.get(`${base}/requests`, anyone, handle((req) => deals.requests.open(ws(req))));
router.post(`${base}/bookings/:dealId/requests`, anyone, smallBody,
    handle((req) => deals.requests.add(ws(req), me(req), req.params.dealId, parse(schemas.request, req.body)), 201));
router.post(`${base}/requests/:requestId/done`, anyone, smallBody,
    handle((req) => deals.requests.finish(ws(req), me(req), req.params.requestId, parse(schemas.resolution, req.body))));

module.exports = router;
