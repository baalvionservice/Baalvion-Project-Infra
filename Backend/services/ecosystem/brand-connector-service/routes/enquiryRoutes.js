'use strict';
const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const ctrl = require('../controller/enquiryController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { loadStaff, requireStaff } = require('../middleware/staffMiddleware');
const router = Router();

// Anonymous form posts get a much tighter limit than the signed-in API.
const submitLimit = rateLimit({
    windowMs: 60_000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many submissions, try again in a minute' } },
});

router.post('/public', submitLimit, ctrl.submit);
router.get('/', authMiddleware, loadStaff, requireStaff(), ctrl.list);
router.post('/bulk', authMiddleware, loadStaff, requireStaff(), ctrl.bulk);
router.patch('/:id', authMiddleware, loadStaff, requireStaff(), ctrl.review);

module.exports = router;
