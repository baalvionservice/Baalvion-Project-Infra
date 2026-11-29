'use strict';
// Developer API: authenticated with a Baalvion API key, never with provider credentials.
const express = require('express');
const { z } = require('zod');
const { requireApiKey } = require('../middleware/apiKey');
const v = require('../middleware/validate');
const { ok } = require('../utils/respond');
const catalog = require('../registry/catalog');
const jobs = require('../service/jobs');
const wallet = require('../service/wallet');
const db = require('../db/pool');

const r = express.Router();
r.use(express.json({ limit: '64kb' }));
r.use(requireApiKey);

r.get('/models', async (req, res) => {
    const models = await catalog.list();
    ok(res, models.filter((m) => m.available));
});

r.get('/credits', async (req, res) => ok(res, await wallet.summary(db, req.actor.userId)));

r.post('/generations', v.body(z.object({
    model: z.string().min(1).max(80),
    input: z.record(z.unknown()).default({}),
})), async (req, res) => {
    const { job, replayed } = await jobs.create(req.actor, {
        modelId: req.body.model,
        params: req.body.input,
        apiKeyId: req.actor.apiKeyId,
        idempotencyKey: req.get('Idempotency-Key') || null,
    });
    res.locals.jobId = job.id;
    ok(res, jobs.present(job), replayed ? 200 : 202);
});

r.get('/generations/:id', async (req, res) => {
    if (!z.string().uuid().safeParse(req.params.id).success) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Generation not found.' } });
    res.locals.jobId = req.params.id;
    return ok(res, await jobs.get(req.actor.userId, req.params.id));
});

r.post('/generations/:id/cancel', async (req, res) => {
    if (!z.string().uuid().safeParse(req.params.id).success) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Generation not found.' } });
    return ok(res, await jobs.cancel(req.actor.userId, req.params.id));
});

module.exports = r;
