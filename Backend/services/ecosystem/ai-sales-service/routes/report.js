'use strict';
const express = require('express');
const { z } = require('zod');
const { inRole } = require('../middleware/auth');
const report = require('../service/report');
const { parse, handle } = require('./http');

const router = express.Router();
const query = z.object({
    day: z.string().regex(/^20\d{2}-\d{2}-\d{2}$/)
        .refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), 'Not a real date'),
});

router.get('/workspaces/:workspaceId/report', inRole(), handle((req) => report.day(req.workspace, parse(query, req.query).day)));
router.get('/workspaces/:workspaceId/attention', inRole(), handle((req) => report.now(req.workspace)));

module.exports = router;
