'use strict';
// Central email console. Mounted at /v1/admin/email (staff-admin only) — see v1.js.
// All of it is served by the shared email hub (@baalvion/email): delivery log, failures, stats,
// template previews and switches, global settings, resend and test-send.
const express = require('express');
const { getEmailHub, createEmailAdminRouter } = require('@baalvion/email');
const logger = require('../utils/logger');
const { requireStaffAdmin } = require('../middleware/authMiddleware');

const hub = () => getEmailHub({ source: 'admin-service', logger });

const router = express.Router();
router.use(requireStaffAdmin);
// Lazy: the hub (and its database pool) is created on the first request, not at boot.
let inner;
router.use((req, res, next) => {
    inner ||= createEmailAdminRouter({ express, hub: hub(), actor: (r) => (r.user && (r.user.email || r.user.id)) || 'staff' });
    return inner(req, res, next);
});

/** Public SES/SNS delivery-event webhook (signature-verified inside the package). */
const webhook = express.Router();
webhook.post('/', express.text({ type: '*/*', limit: '256kb' }), async (req, res) => {
    try {
        const result = await hub().handleSns({ body: req.body, verify: process.env.SES_WEBHOOK_VERIFY !== 'false' });
        return res.status(200).json({ success: true, ...result });
    } catch (err) {
        return res.status(err.statusCode || 400).json({ success: false, error: { message: err.message } });
    }
});

module.exports = router;
module.exports.webhook = webhook;
