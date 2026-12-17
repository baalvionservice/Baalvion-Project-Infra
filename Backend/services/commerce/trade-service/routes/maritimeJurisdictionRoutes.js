'use strict';
// Maritime jurisdiction resolver — vessel facts in, governing conventions,
// candidate forums and limitation periods out. Reasoning lives in
// @baalvion/maritime-jurisdiction; this only binds it to the vessel registry.
const router = require('express').Router();
const c = require('../controller/maritimeJurisdictionController');

router.get('/conventions', c.listConventions);
router.post('/resolve', c.resolveIncident);

module.exports = router;
