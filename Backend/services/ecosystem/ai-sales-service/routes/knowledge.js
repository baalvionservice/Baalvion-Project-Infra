'use strict';
const express = require('express');
const { z } = require('zod');
const { inRole } = require('../middleware/auth');
const knowledge = require('../service/knowledge');
const { smallBody, parse, handle, uuidParam, me } = require('./http');

const router = express.Router();
router.param('documentId', uuidParam('Document'));
// Room for 100,000 characters of any script once escaped inside JSON.
const documentBody = express.json({ limit: '700kb' });

const document = z.object({
    title: z.string().trim().min(2).max(120),
    format: z.enum(['text', 'table']),
    content: z.string().trim().min(1).max(100000),
    inUse: z.boolean(),
}).strict();

const schemas = {
    document,
    change: document.extend({ revision: z.number().int().min(1) }),
    use: z.object({ inUse: z.boolean() }).strict(),
    question: z.object({ q: z.string().trim().min(2).max(300) }),
};

const ws = '/workspaces/:workspaceId/knowledge';
const anyone = inRole();
const managers = inRole('owner', 'manager');
const one = `${ws}/:documentId`;

router.get(ws, anyone, handle((req) => knowledge.list(req.workspace)));
router.get(`${ws}/search`, anyone, handle((req) => knowledge.search(req.workspace, parse(schemas.question, req.query).q)));
router.get(one, anyone, handle((req) => knowledge.get(req.workspace, req.params.documentId)));
// The role is checked before the large body is read.
router.post(ws, managers, documentBody,
    handle((req) => knowledge.save(req.workspace, me(req), null, parse(schemas.document, req.body)), 201));
router.put(one, managers, documentBody,
    handle((req) => knowledge.save(req.workspace, me(req), req.params.documentId, parse(schemas.change, req.body))));
router.post(`${one}/use`, managers, smallBody,
    handle((req) => knowledge.setInUse(req.workspace, me(req), req.params.documentId, parse(schemas.use, req.body).inUse)));
router.post(`${one}/remove`, managers, handle((req) => knowledge.remove(req.workspace, me(req), req.params.documentId)));

module.exports = router;
