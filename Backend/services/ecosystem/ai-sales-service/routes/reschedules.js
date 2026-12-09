'use strict';
const express = require('express');
const { z } = require('zod');
const { inRole, UUID } = require('../middleware/auth');
const reschedules = require('../service/reschedules');
const { smallBody, parse, handle, uuidParam, me } = require('./http');

const router = express.Router();
router.param('rescheduleId', uuidParam('Call request'));
router.param('appointmentId', uuidParam('Appointment'));

const uuid = z.string().regex(UUID);
const schemas = {
    request: z.object({ agentId: uuid, appointmentIds: z.array(uuid).min(1).max(200).optional() }).strict(),
    mayCall: z.object({ mayCall: z.boolean() }).strict(),
};

const ws = '/workspaces/:workspaceId';
const managers = inRole('owner', 'manager');

router.get(`${ws}/reschedules`, inRole(), handle((req) => reschedules.overview(req.workspace)));
router.post(`${ws}/reschedules`, managers, smallBody,
    handle((req) => reschedules.request(req.workspace, me(req), parse(schemas.request, req.body)), 201));
router.post(`${ws}/reschedules/:rescheduleId/stop`, managers, handle((req) => reschedules.stop(req.workspace, me(req), req.params.rescheduleId)));
router.post(`${ws}/appointments/:appointmentId/may-call`, managers, smallBody,
    handle((req) => reschedules.setMayCall(req.workspace, me(req), req.params.appointmentId, parse(schemas.mayCall, req.body).mayCall)));

module.exports = router;
