'use strict';
const express = require('express');
const { z } = require('zod');
const { inRole } = require('../middleware/auth');
const messages = require('../service/messages');
const actions = require('../service/agentActions');
const calls = require('../service/calls');
const { smallBody, parse, handle, uuidParam, me } = require('./http');

const router = express.Router();
router.param('messageId', uuidParam('Message'));
router.param('callId', uuidParam('Call'));

const ws = '/workspaces/:workspaceId';
const anyone = inRole();
const done = z.object({ done: z.boolean() }).strict();

router.get(`${ws}/messages`, anyone, handle((req) => messages.list(req.workspace)));
router.post(`${ws}/messages/:messageId`, anyone, smallBody,
    handle((req) => messages.setDone(req.workspace, me(req), req.params.messageId, parse(done, req.body).done)));
router.get(`${ws}/calls/:callId/actions`, anyone, handle(async (req) => {
    await calls.get(req.workspace, req.params.callId);
    return actions.forCall(req.workspace, req.params.callId);
}));

module.exports = router;
