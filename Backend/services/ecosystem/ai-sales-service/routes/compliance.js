'use strict';
const express = require('express');
const { z } = require('zod');
const { requireOperator, inRole, UUID } = require('../middleware/auth');
const { USE_CASES, LANGUAGES, DECISIONS } = require('../domain/compliance');
const compliance = require('../service/compliance');
const complaints = require('../service/complaints');
const { smallBody, parse, handle, uuidParam, me } = require('./http');

const router = express.Router();
// Call scripts make this one body larger than the rest.
const profileBody = express.json({ limit: '256kb' });

router.param('complaintId', uuidParam('Complaint'));
router.param('tenantId', uuidParam('Compliance submission'));

const text = (max) => z.string().trim().max(max).optional();
const email = z.string().trim().email().max(254).optional();

const details = z.object({
    legalName: text(200),
    brandName: text(120),
    companyRegistrationNumber: text(60),
    registeredAddress: text(500),
    officialEmail: email,
    website: z.string().trim().url().max(300).regex(/^https?:\/\//i, 'Use a web address').optional(),
    businessDescription: text(2000),
    representativeName: text(120),
    representativeDesignation: text(120),
    representativeEmail: email,
    representativePhone: text(30),
    useCases: z.array(z.enum(USE_CASES)).max(USE_CASES.length).refine((u) => new Set(u).size === u.length, 'Each once').optional(),
    scripts: z.array(z.object({
        title: z.string().trim().min(2).max(120),
        useCase: z.enum(USE_CASES),
        language: z.enum(LANGUAGES),
        text: z.string().trim().min(10).max(4000),
    }).strict()).max(20).optional(),
    principalEntityId: text(80),
    registrationNotes: text(1000),
    telecomProvider: text(120),
    requestedNumbers: text(500),
    documents: z.array(z.object({
        title: z.string().trim().min(2).max(160),
        reference: z.string().trim().min(1).max(200),
    }).strict()).max(30).optional(),
    consentProcess: text(2000),
    preferenceCheckProcess: text(2000),
    complaintContact: text(300),
}).strict();

const schemas = {
    profile: z.object({
        details,
        pan: z.string().trim().toUpperCase().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, 'A PAN looks like ABCDE1234F').optional(),
        confirmReapproval: z.boolean().optional(),
    }).strict(),
    decision: z.object({
        decision: z.enum(Object.keys(DECISIONS)),
        revision: z.number().int().positive(),
        note: z.string().trim().min(10).max(2000),
        approvedUseCases: z.array(z.enum(USE_CASES)).max(USE_CASES.length).optional(),
        approvedNumbers: z.string().trim().min(3).max(500).optional(),
        validUntil: z.string().date().optional(),
        requiresPreferenceCheck: z.boolean().optional(),
        preferenceCheckDays: z.number().int().min(1).max(365).optional(),
    }).strict(),
    queue: z.object({ status: z.string().max(30).optional() }),
    checks: z.object({
        numbers: z.array(z.string().trim().min(1).max(30)).min(1).max(500),
        result: z.enum(['clear', 'blocked']),
        source: z.string().trim().min(2).max(200),
        checkedAt: z.string().datetime({ offset: true }).optional(),
    }).strict(),
    complaint: z.object({
        leadId: z.string().regex(UUID).optional(),
        phone: z.string().trim().min(3).max(30).optional(),
        description: z.string().trim().min(5).max(2000),
        stopContact: z.boolean().optional(),
    }).strict().refine((c) => c.leadId || c.phone, 'Give the lead or a phone number'),
    resolution: z.object({ resolution: z.string().trim().min(5).max(2000) }).strict(),
};

const ws = '/workspaces/:workspaceId';

router.get(`${ws}/compliance`, inRole(), handle((req) => compliance.get(req.workspace)));
router.put(`${ws}/compliance`, inRole('owner'), profileBody,
    handle((req) => compliance.save(req.workspace, me(req), parse(schemas.profile, req.body))));
router.post(`${ws}/compliance/submit`, inRole('owner'), handle((req) => compliance.submit(req.workspace, me(req))));

router.get(`${ws}/preference-checks`, inRole('owner', 'manager'), handle((req) => compliance.listChecks(req.workspace)));
router.post(`${ws}/preference-checks`, inRole('owner', 'manager'), smallBody,
    handle((req) => compliance.addChecks(req.workspace, me(req), parse(schemas.checks, req.body)), 201));

// Anyone on the team may take a complaint; a manager closes it.
router.get(`${ws}/complaints`, inRole(), handle((req) => complaints.list(req.workspace)));
router.post(`${ws}/complaints`, inRole(), smallBody,
    handle((req) => complaints.add(req.workspace, me(req), parse(schemas.complaint, req.body)), 201));
router.post(`${ws}/complaints/:complaintId/resolve`, inRole('owner', 'manager'), smallBody,
    handle((req) => complaints.resolve(req.workspace, me(req), req.params.complaintId, parse(schemas.resolution, req.body))));

router.get('/platform/compliance', requireOperator, handle((req) => compliance.platform.list(parse(schemas.queue, req.query))));
router.get('/platform/compliance/:tenantId', requireOperator,
    handle((req) => compliance.platform.get(me(req), req.params.tenantId)));
router.post('/platform/compliance/:tenantId/decisions', requireOperator, smallBody,
    handle((req) => compliance.platform.decide(me(req), req.params.tenantId, parse(schemas.decision, req.body)), 201));

module.exports = router;
