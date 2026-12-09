'use strict';
// Developer API (/api/v1): authenticated with a Baalvion API key, never with provider
// credentials. A request names a model; which provider serves it is Baalvion's business unless
// the caller asks for one.
const express = require('express');
const { z } = require('zod');
const { requireApiKey, requireScope } = require('../middleware/apiKey');
const apiWorkspaces = require('./publicWorkspaces');
const v = require('../middleware/validate');
const { ok } = require('../utils/respond');
const catalog = require('../registry/catalog');
const jobs = require('../service/jobs');
const wallet = require('../service/wallet');
const developer = require('../service/developer');
const files = require('../service/files');
const config = require('../config/appConfig');
const routing = require('../service/routing');
const selection = require('../service/selection');
const db = require('../db/pool');

const router = express.Router();
const parseJson = express.json({ limit: '64kb' });
// File bodies arrive raw and are read by the upload handler.
router.use((req, res, next) => (req.path === '/uploads' || /^\/workspaces\/[^/]+\/files$/.test(req.path) ? next() : parseJson(req, res, next)));
router.use(requireApiKey);

// Everything about generating; workspace routes carry their own permissions.
router.use(['/models', '/providers', '/generations', '/uploads'], requireScope('generate'));
router.use('/workspaces', apiWorkspaces);

const notFound = (res, message) => res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message } });
const isUuid = (s) => z.string().uuid().safeParse(s).success;

router.get('/models', async (req, res) => ok(res, (await catalog.list({ channel: 'api' })).filter((m) => m.available)));

router.get('/models/:id', async (req, res) => ok(res, await catalog.describeOne(req.params.id, { channel: 'api' })));

router.get('/providers', async (req, res) => ok(res, (await catalog.publicProviders('api')).filter((p) => p.availableModels > 0)));

router.get('/credits', async (req, res) => ok(res, await wallet.summary(db, req.actor.userId)));

router.get('/usage', v.query(z.object({ days: z.coerce.number().int().min(1).max(90).default(30) })), async (req, res) => ok(res, await developer.usage(req.actor.userId, req.valid.days)));

const generationBody = z.object({
    model: z.string().min(1).max(80),
    prompt: z.string().max(10_000).optional(),
    parameters: z.record(z.unknown()).optional(),
    // `input` is accepted as another name for `parameters`.
    input: z.record(z.unknown()).optional(),
    provider: z.string().min(1).max(40).optional(),
    routing: z.enum(routing.STRATEGIES).optional(),
    // With model "auto".
    task: z.string().min(1).max(40).optional(),
    mode: z.enum(selection.MODES).optional(),
    max_credits: z.number().int().min(1).max(1_000_000).optional(),
}).strict();

router.post('/models/select', v.body(z.object({
    task: z.string().min(1).max(40), mode: z.enum(selection.MODES).optional(), max_credits: z.number().int().min(1).max(1_000_000).optional(),
    prompt: z.string().max(10_000).optional(), parameters: z.record(z.unknown()).optional(),
}).strict()), async (req, res) => {
    const { task, mode, max_credits: maxCredits, prompt, parameters } = req.body;
    ok(res, await selection.recommend(req.actor.userId, {
        task, mode, maxCredits, channel: 'api',
        params: { ...(parameters || {}), ...(prompt !== undefined ? { prompt } : {}) },
        resolveMedia: (m, p) => jobs.resolveMedia(req.actor.userId, m, p),
    }));
});

router.post('/generations', v.body(generationBody), async (req, res) => {
    const { model, prompt, parameters, input, provider, routing: strategy, task, mode, max_credits: maxCredits } = req.body;
    const { job, replayed } = await jobs.create(req.actor, {
        modelId: model,
        params: { ...(input || {}), ...(parameters || {}), ...(prompt !== undefined ? { prompt } : {}) },
        provider,
        strategy,
        task,
        mode,
        maxCredits,
        apiKeyId: req.actor.apiKeyId,
        idempotencyKey: req.get('Idempotency-Key') || null,
    });
    res.locals.jobId = job.id;
    ok(res, await jobs.view(job), replayed ? 200 : 202);
});

// Files for models that take one. The body is the file; they expire unless deleted sooner.
router.post('/uploads', async (req, res) => {
    const asked = req.get('X-Expires-In');
    const ttl = asked === undefined ? config.limits.apiUploadTtlSec : Number(asked);
    if (!Number.isInteger(ttl) || ttl < 300 || ttl > 30 * 86_400) {
        return res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'X-Expires-In is in seconds, from 300 (five minutes) to 2592000 (30 days).' } });
    }
    return ok(res, await files.upload(req.actor.userId, req, { source: 'api', expiresInSec: ttl }), 201);
});
router.get('/uploads', v.query(z.object({ kind: z.enum(['image', 'audio', 'video']).optional(), limit: z.coerce.number().int().min(1).max(100).default(50), before: z.string().datetime().optional() })),
    async (req, res) => ok(res, await files.list(req.actor.userId, req.valid)));
router.get('/uploads/:id', async (req, res) => (isUuid(req.params.id) ? ok(res, await files.get(req.actor.userId, req.params.id)) : notFound(res, 'File not found.')));
router.delete('/uploads/:id', async (req, res) => {
    if (!isUuid(req.params.id)) return notFound(res, 'File not found.');
    await files.remove(req.actor.userId, req.params.id);
    return ok(res, { deleted: true });
});

router.get('/generations', v.query(z.object({
    limit: z.coerce.number().int().min(1).max(100).default(24),
    before: z.string().datetime().optional(),
})), async (req, res) => ok(res, await jobs.list(req.actor.userId, req.valid)));

router.get('/generations/:id', async (req, res) => {
    if (!isUuid(req.params.id)) return notFound(res, 'Generation not found.');
    res.locals.jobId = req.params.id;
    return ok(res, await jobs.get(req.actor.userId, req.params.id));
});

router.post('/generations/:id/cancel', async (req, res) => {
    if (!isUuid(req.params.id)) return notFound(res, 'Generation not found.');
    return ok(res, await jobs.cancel(req.actor.userId, req.params.id));
});

module.exports = router;
