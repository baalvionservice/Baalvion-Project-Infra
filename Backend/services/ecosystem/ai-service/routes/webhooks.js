'use strict';
// Provider callbacks. Bodies are read raw: both signatures are computed over the exact bytes sent.
const express = require('express');
const db = require('../db/pool');
const fal = require('../providers/fal');
const razorpay = require('../billing/razorpay');
const billing = require('../billing/service');

const r = express.Router();
const raw = express.raw({ type: () => true, limit: '2mb' });

// fal's webhook is only a nudge: the job is re-polled at once and the normal path finalises it,
// so a forged or replayed call can at most make us check a status sooner.
r.post('/fal', raw, async (req, res) => {
    const verdict = await fal.verifyWebhook(req.headers, req.body).catch((err) => ({ ok: false, reason: err.message }));
    if (!verdict.ok) {
        console.warn('[ai] fal webhook rejected:', verdict.reason);
        return res.status(401).json({ ok: false });
    }
    let requestId = verdict.requestId;
    try {
        const body = JSON.parse(req.body.toString('utf8'));
        requestId = body.request_id || requestId;
    } catch { /* signature already covered the headers' request id */ }
    await db.query(
        `UPDATE generation_jobs SET next_poll_at = now() WHERE provider = 'fal' AND provider_request_id = $1 AND status IN ('submitted', 'running')`,
        [requestId],
    );
    return res.json({ ok: true });
});

r.post('/razorpay', raw, async (req, res) => {
    const signature = req.get('X-Razorpay-Signature');
    if (!razorpay.verifyWebhook(req.body, signature)) return res.status(401).json({ ok: false });
    let event;
    try { event = JSON.parse(req.body.toString('utf8')); } catch { return res.status(400).json({ ok: false }); }
    const eventId = req.get('X-Razorpay-Event-Id') || `${event.event}:${event.created_at}:${event.payload?.payment?.entity?.id || event.payload?.subscription?.entity?.id || ''}`;
    try {
        await billing.handleWebhook(eventId, event);
        return res.json({ ok: true });
    } catch (err) {
        // A 5xx makes Razorpay retry, which is what we want for a transient failure.
        console.error('[ai] razorpay webhook failed', eventId, err.message);
        return res.status(err.status && err.status < 500 ? 200 : 500).json({ ok: false });
    }
});

module.exports = r;
