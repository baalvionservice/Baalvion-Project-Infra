'use strict';
const express = require('express');
const { z } = require('zod');
const config = require('../config/appConfig');
const { inRole } = require('../middleware/auth');
const { STATUSES } = require('../domain/call');
const calls = require('../service/calls');
const { parse, handle, uuidParam } = require('./http');

const router = express.Router();

router.param('callId', uuidParam('Call'));

const query = z.object({
    status: z.enum(STATUSES).optional(),
    page: z.coerce.number().int().min(1).max(100000).default(1),
    pageSize: z.coerce.number().int().min(1).max(config.limits.maxPageSize).default(config.limits.pageSize),
});

const ws = '/workspaces/:workspaceId';

// Reading only: calls are written by the call desk and, later, by verified provider callbacks.
router.get(`${ws}/calls`, inRole(), handle((req) => calls.list(req.workspace, parse(query, req.query))));
router.get(`${ws}/calls/:callId`, inRole(), handle((req) => calls.get(req.workspace, req.params.callId)));

module.exports = router;
