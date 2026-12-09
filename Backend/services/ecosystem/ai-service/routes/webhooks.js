'use strict';
// Provider callbacks. Bodies are read raw: signatures are computed over the exact bytes sent.
//
// A provider webhook is only a nudge: the job is re-polled at once and the normal path finalises
// it, so a forged or replayed call can at most make us check a status sooner.
const express = require('express');
const crypto = require('node:crypto');
const db = require('../db/pool');
const adapters = require('../providers');
const providers = require('../service/providers');
const razorpay = require('../billing/razorpay');
const billing = require('../billing/service');
const paypal = require('../billing/paypal');
const international = require('../billing/international');

const router = express.Router();
const raw = express.raw({ type: () => true, limit: '2mb' });
const parse = (buf) => { try { return JSON.parse(buf.toString('utf8')); } catch { return null; } };

const nudge = (provider, column, value) => db.query(
    `UPDATE generation_jobs SET next_poll_at = now() WHERE provider = $1 AND ${column} = $2 AND status IN ('submitted', 'running')`,
    [provider, value],
);

const reject = (res, provider, reason) => {
    console.warn(JSON.stringify({ evt: 'provider.webhook_rejected', provider, reason }));
    return res.status(401).json({ ok: false });
};

router.post('/fal', raw, async (req, res) => {
    const verdict = await adapters.get('fal').verifyWebhook(req.headers, req.body).catch((err) => ({ ok: false, reason: err.message }));
    if (!verdict.ok) return reject(res, 'fal', verdict.reason);
    await nudge('fal', 'provider_request_id', parse(req.body)?.request_id || verdict.requestId);
    return res.json({ ok: true });
});

router.post('/replicate', raw, async (req, res) => {
    const replicate = adapters.get('replicate');
    const { values } = await providers.credentials('replicate');
    const secret = values.api_key ? await replicate.webhookSecret(values).catch(() => null) : null;
    const verdict = replicate.verifyWebhook(req.headers, req.body, secret);
    if (!verdict.ok) return reject(res, 'replicate', verdict.reason);
    const id = parse(req.body)?.id;
    if (id) await nudge('replicate', 'provider_request_id', id);
    return res.json({ ok: true });
});

router.post('/runware', raw, async (req, res) => {
    const job = String(req.query.job || '');
    const given = Buffer.from(String(req.query.token || ''));
    const expected = Buffer.from(adapters.get('runware').webhookToken(job));
    if (!/^[0-9a-f-]{36}$/.test(job) || given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return reject(res, 'runware', 'bad_token');
    await nudge('runware', 'id', job);
    return res.json({ ok: true });
});

router.post('/razorpay', raw, async (req, res) => {
    const signature = req.get('X-Razorpay-Signature');
    if (!razorpay.verifyWebhook(req.body, signature)) return res.status(401).json({ ok: false });
    const event = parse(req.body);
    if (!event) return res.status(400).json({ ok: false });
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

router.post('/paypal', raw, async (req, res) => {
    const event = parse(req.body);
    if (!event?.id || !(await paypal.verifyWebhook(req.headers, event))) return res.status(401).json({ ok: false });
    try {
        await international.handleWebhook(event);
        return res.json({ ok: true });
    } catch (err) {
        console.error('[ai] paypal webhook failed', event.id, err.message);
        return res.status(err.status && err.status < 500 ? 200 : 500).json({ ok: false });
    }
});

module.exports = router;
