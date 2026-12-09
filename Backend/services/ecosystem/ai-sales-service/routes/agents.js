'use strict';
const express = require('express');
const { z } = require('zod');
const { inRole } = require('../middleware/auth');
const { configSchema } = require('../domain/agent');
const agents = require('../service/agents');
const { smallBody, parse, handle, uuidParam, me } = require('./http');

const router = express.Router();
// Questions, answers and scripts make an agent larger than other requests.
const agentBody = express.json({ limit: '256kb' });

router.param('agentId', uuidParam('Agent'));

const name = z.string().trim().min(2).max(80);
const revision = z.number().int().positive();

const schemas = {
    create: z.object({ template: z.string().max(40), name }).strict(),
    save: z.object({ revision, name, config: configSchema }).strict(),
    publish: z.object({ revision }).strict(),
};

const ws = '/workspaces/:workspaceId';
const managers = inRole('owner', 'manager');

router.get(`${ws}/agent-templates`, managers, handle(() => agents.templates()));
router.get(`${ws}/agents`, managers, handle((req) => agents.list(req.workspace)));
router.post(`${ws}/agents`, managers, smallBody,
    handle((req) => agents.create(req.workspace, me(req), parse(schemas.create, req.body)), 201));
router.get(`${ws}/agents/:agentId`, managers, handle((req) => agents.get(req.workspace, req.params.agentId)));
router.put(`${ws}/agents/:agentId`, managers, agentBody,
    handle((req) => agents.save(req.workspace, me(req), req.params.agentId, parse(schemas.save, req.body))));
router.post(`${ws}/agents/:agentId/publish`, managers, smallBody,
    handle((req) => agents.publish(req.workspace, me(req), req.params.agentId, parse(schemas.publish, req.body)), 201));
router.post(`${ws}/agents/:agentId/archive`, managers,
    handle((req) => agents.setArchived(req.workspace, me(req), req.params.agentId, true)));
router.post(`${ws}/agents/:agentId/restore`, managers,
    handle((req) => agents.setArchived(req.workspace, me(req), req.params.agentId, false)));

module.exports = router;
