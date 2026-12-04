'use strict';
const express = require('express');
const { z } = require('zod');
const { requireOperator } = require('../middleware/auth');
const { INDUSTRIES } = require('../domain/market');
const activity = require('../service/activity');
const workspaces = require('../service/workspaces');
const { smallBody, parse, handle, uuidParam, me } = require('./http');

const router = express.Router();
router.param('activityId', uuidParam('Workspace'));

const sector = z.object({ industry: z.enum(Object.keys(INDUSTRIES)) }).strict();

router.get('/platform/sectors', requireOperator, handle(() => activity.sectors()));
router.get('/platform/activity', requireOperator, handle(() => activity.all()));
router.get('/platform/activity/:activityId', requireOperator, handle((req) => activity.one(req.params.activityId)));
router.post('/platform/activity/:activityId/sector', requireOperator, smallBody,
    handle((req) => workspaces.setIndustry(req.params.activityId, me(req), parse(sector, req.body).industry)));

module.exports = router;
