'use strict';
const express = require('express');
const { z } = require('zod');
const config = require('../config/appConfig');
const { inRole, requireOperator, UUID } = require('../middleware/auth');
const campaigns = require('../service/campaigns');
const { smallBody, parse, handle, uuidParam, me } = require('./http');

const uuid = z.string().regex(UUID);
const create = z.object({
    name: z.string().trim().min(2).max(120),
    agentId: uuid,
    lines: z.number().int().min(1).max(100),
    list: z.discriminatedUnion('kind', [
        z.object({
            kind: z.literal('file'), filename: z.string().trim().min(1).max(200), csv: z.string().min(1), projectId: uuid.nullable(),
            // The business's word that everyone in the file agreed to be called, where, and on what day.
            declaration: z.object({
                source: z.string().trim().min(5).max(150),
                date: z.string().regex(/^20\d{2}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d)) && Date.parse(d) <= Date.now(), 'Not a real date, or in the future'),
            }).strict().optional(),
        }).strict(),
        z.object({ kind: z.literal('leads'), projectId: uuid.nullable() }).strict(),
        z.object({ kind: z.literal('source'), sourceId: uuid, projectId: uuid.nullable() }).strict(),
    ]),
}).strict();

const router = express.Router();
const managers = inRole('owner', 'manager');
const base = '/workspaces/:workspaceId/campaigns';
router.param('campaignId', uuidParam('Campaign'));

router.get('/platform/campaigns', requireOperator, handle(() => campaigns.overview()));
router.get(base, managers, handle((req) => campaigns.list(req.workspace)));
router.post(base, managers, express.json({ limit: config.limits.importMaxBytes * 2 }),
    handle((req) => campaigns.create(req.workspace, me(req), parse(create, req.body)), 201));
router.get(`${base}/:campaignId`, managers, handle((req) => campaigns.get(req.workspace, req.params.campaignId)));
router.post(`${base}/:campaignId/start`, managers, smallBody, handle((req) => campaigns.start(req.workspace, me(req), req.params.campaignId)));
router.post(`${base}/:campaignId/pause`, managers, smallBody, handle((req) => campaigns.halt(req.workspace, me(req), req.params.campaignId, 'paused')));
router.post(`${base}/:campaignId/stop`, managers, smallBody, handle((req) => campaigns.halt(req.workspace, me(req), req.params.campaignId, 'stopped')));

module.exports = router;
