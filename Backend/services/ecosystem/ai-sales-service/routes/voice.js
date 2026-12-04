'use strict';
const express = require('express');
const { z } = require('zod');
const { requireOperator, inRole, UUID } = require('../middleware/auth');
const voice = require('../service/voice');
const { smallBody, parse, handle, uuidParam, me } = require('./http');

const router = express.Router();

router.param('lineId', uuidParam('Number'));
router.param('voiceAccountId', uuidParam('Workspace'));

const schemas = {
    dial: z.object({ agentId: z.string().regex(UUID) }).strict(),
    line: z.object({ phone: z.string().trim().min(6).max(30), workspaceId: z.string().regex(UUID), agentId: z.string().regex(UUID) }).strict(),
};

const ws = '/workspaces/:workspaceId';

router.get(`${ws}/voice`, inRole(), handle((req) => voice.status(req.workspace)));
router.post(`${ws}/calls/dial`, inRole(), smallBody,
    handle((req) => voice.dialNext(req.workspace, me(req), parse(schemas.dial, req.body)), 201));

router.get('/platform/voice', requireOperator, handle(() => voice.platform.status()));
router.get('/platform/voice/accounts/:voiceAccountId', requireOperator, handle((req) => voice.platform.account(req.params.voiceAccountId)));
router.get('/platform/voice/lines', requireOperator, handle(() => voice.platform.lines()));
router.post('/platform/voice/lines', requireOperator, smallBody,
    handle((req) => voice.platform.addLine(me(req), parse(schemas.line, req.body)), 201));
router.post('/platform/voice/lines/:lineId/remove', requireOperator,
    handle((req) => voice.platform.removeLine(me(req), req.params.lineId)));

module.exports = router;
