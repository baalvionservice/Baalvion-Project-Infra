'use strict';
// Brand, library and social routes under /v1/workspaces/:ws. Each service call resolves the
// caller's membership itself, so no route can forget to.
const express = require('express');
const { z } = require('zod');
const v = require('../middleware/validate');
const { requireVerifiedEmail } = require('../middleware/auth');
const { uploadLimiter, generateLimiter } = require('../middleware/rateLimit');
const { ok } = require('../utils/respond');
const brands = require('../service/brands');
const content = require('../service/content');
const posts = require('../service/posts');
const social = require('../service/social');
const analytics = require('../service/analytics');
const video = require('../service/video');
const schedules = require('../service/schedules');
const workflows = require('../service/workflows');
const copy = require('../service/copy');
const workspaces = require('../service/workspaces');
const { badRequest } = require('../utils/errors');

const router = express.Router({ mergeParams: true });
const uuid = z.string().uuid();
const maybeId = uuid.nullable().optional();
const text = (max) => z.string().trim().max(max);
const tags = z.array(text(100)).max(60);

for (const name of ['brandId', 'snippetId', 'fileId', 'folderId', 'postId', 'targetId', 'queueId', 'profileId', 'setId', 'workflowId', 'runId', 'copyId', 'taskId', 'scheduleId']) {
    router.param(name, (req, res, next, value) => (uuid.safeParse(value).success ? next() : res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Not found.' } })));
}
const who = (req) => [req.actor.userId, req.params.ws];

// Nothing below is reachable without membership, whatever the handler does. The services check
// again, with the role each action needs.
router.use(async (req, res, next) => {
    await workspaces.access(req.actor.userId, req.params.ws, 'read');
    next();
});

// ---- brands ---------------------------------------------------------------------------------
const brand = z.object({
    name: text(80).min(1), tagline: text(200).nullable(), description: text(2000).nullable(), voice: text(1000).nullable(), visualStyle: text(500).nullable(),
    language: text(40).min(2), colors: z.array(z.object({ name: text(40).min(1), hex: z.string().regex(/^#[0-9a-fA-F]{6}$/) })).max(12),
    defaultHashtags: tags, descriptions: z.array(z.object({ label: text(60).min(1), text: text(2000).min(1) })).max(10),
    preferences: z.object({ emoji: z.boolean().optional(), callToAction: text(200).optional(), avoid: text(500).optional(), accounts: z.array(uuid).max(20).optional() }),
    logoUploadId: uuid.nullable(),
}).partial().strict();
const clean = (b) => (b.defaultHashtags ? { ...b, defaultHashtags: posts.cleanTags(b.defaultHashtags) } : b);

router.get('/brands', async (req, res) => ok(res, await brands.list(...who(req))));
router.post('/brands', v.body(brand.required({ name: true })), async (req, res) => ok(res, await brands.save(...who(req), null, clean(req.body)), 201));
router.get('/brands/:brandId', async (req, res) => ok(res, await brands.get(...who(req), req.params.brandId)));
router.patch('/brands/:brandId', v.body(brand), async (req, res) => ok(res, await brands.save(...who(req), req.params.brandId, clean(req.body))));
router.delete('/brands/:brandId', async (req, res) => { await brands.remove(...who(req), req.params.brandId); ok(res, { deleted: true }); });
router.post('/brands/:brandId/apply', v.body(z.object({ prompt: text(10_000).min(1) })), async (req, res) => ok(res, await brands.applyToPrompt(...who(req), req.params.brandId, req.body.prompt)));

router.get('/snippets', v.query(z.object({ kind: z.enum(['prompt', 'caption']).optional(), brandId: uuid.optional() })), async (req, res) => ok(res, await brands.snippets(...who(req), req.valid)));
router.post('/snippets', v.body(z.object({ kind: z.enum(['prompt', 'caption']), name: text(80).min(1), body: text(5000).min(1), brandId: maybeId })), async (req, res) => ok(res, await brands.addSnippet(...who(req), req.body), 201));
router.delete('/snippets/:snippetId', async (req, res) => { await brands.removeSnippet(...who(req), req.params.snippetId); ok(res, { deleted: true }); });

// ---- library --------------------------------------------------------------------------------
router.get('/files', v.query(z.object({
    kind: z.enum(['image', 'video', 'audio']).optional(), folderId: uuid.optional(), brandId: uuid.optional(), q: z.string().max(100).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(60), before: z.string().datetime().optional(),
})), async (req, res) => ok(res, await content.list(...who(req), req.valid)));
// Raw body, like /v1/uploads; where to file it comes from the query.
router.post('/files', requireVerifiedEmail, uploadLimiter(), async (req, res) => {
    const where = z.object({ folderId: uuid.optional(), brandId: uuid.optional() }).safeParse(req.query);
    if (!where.success) throw badRequest('Folder or brand is not valid.');
    ok(res, await content.upload(...who(req), req, where.data), 201);
});
router.post('/files/from-output', v.body(z.object({ outputId: uuid, folderId: maybeId, brandId: maybeId })), async (req, res) => ok(res, await content.saveOutput(...who(req), req.body.outputId, req.body), 201));
router.patch('/files/:fileId', v.body(z.object({ title: text(160).nullable().optional(), folderId: maybeId, brandId: maybeId })), async (req, res) => ok(res, await content.update(...who(req), req.params.fileId, req.body)));
router.delete('/files/:fileId', async (req, res) => { await content.remove(...who(req), req.params.fileId); ok(res, { deleted: true }); });
const clips = z.object({
    clips: z.array(z.object({ start: z.number().min(0), end: z.number().min(0) }).strict()).max(10).optional(),
    count: z.number().int().min(1).max(10).optional(), seconds: z.number().min(1).max(180).optional(), aspect: z.string().max(10).optional(),
}).strict();
router.post('/files/:fileId/clips', requireVerifiedEmail, uploadLimiter(), v.body(clips), async (req, res) => ok(res, await video.create(...who(req), req.params.fileId, 'clips', req.body), 202));
router.post('/files/:fileId/audio', requireVerifiedEmail, uploadLimiter(), async (req, res) => ok(res, await video.create(...who(req), req.params.fileId, 'audio'), 202));
router.get('/media-tasks/:taskId', async (req, res) => ok(res, await video.get(...who(req), req.params.taskId)));
router.get('/folders', async (req, res) => ok(res, await content.folders(...who(req))));
router.post('/folders', v.body(z.object({ name: text(80).min(1) })), async (req, res) => ok(res, await content.createFolder(...who(req), req.body.name), 201));
router.delete('/folders/:folderId', async (req, res) => { await content.removeFolder(...who(req), req.params.folderId); ok(res, { deleted: true }); });

// ---- social ---------------------------------------------------------------------------------
const target = z.object({
    platform: z.string().max(20), profileId: maybeId,
    title: text(500).nullable().optional(), body: text(70_000).nullable().optional(), hashtags: tags.nullable().optional(),
    options: z.object({ privacy: z.string().max(40).optional(), madeForKids: z.boolean().optional() }).strict().optional(),
});
const post = z.object({
    title: text(200).min(1), body: text(70_000).optional(), hashtags: tags.optional(), brandId: maybeId,
    mediaIds: z.array(uuid).max(20).optional(),
    targets: z.array(target).max(10).refine((t) => new Set(t.map((x) => x.platform)).size === t.length, 'Each platform once.').optional(),
});

router.get('/platforms', async (req, res) => ok(res, await social.platformList({ staff: req.actor.roles.length > 0 })));
router.get('/posts', v.query(z.object({
    status: z.enum(['draft', 'scheduled', 'due', 'published', 'failed', 'canceled']).optional(), platform: z.string().max(20).optional(),
    from: z.string().datetime().optional(), to: z.string().datetime().optional(), q: z.string().max(100).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(100),
})), async (req, res) => ok(res, await posts.list(...who(req), req.valid)));
router.post('/posts', v.body(post), async (req, res) => ok(res, await posts.create(...who(req), req.body), 201));
router.get('/posts/:postId', async (req, res) => ok(res, await posts.get(...who(req), req.params.postId)));
router.patch('/posts/:postId', v.body(post.partial().extend({ revision: z.number().int().optional() })), async (req, res) => ok(res, await posts.update(...who(req), req.params.postId, req.body)));
router.delete('/posts/:postId', async (req, res) => { await posts.remove(...who(req), req.params.postId); ok(res, { deleted: true }); });
router.post('/posts/:postId/duplicate', async (req, res) => ok(res, await posts.duplicate(...who(req), req.params.postId), 201));
router.post('/posts/:postId/schedule', v.body(z.object({ at: z.string().datetime() })), async (req, res) => ok(res, await posts.schedule(...who(req), req.params.postId, req.body)));
router.post('/posts/:postId/queue', v.body(z.object({ queueId: uuid })), async (req, res) => ok(res, await posts.enqueue(...who(req), req.params.postId, req.body.queueId)));
router.post('/posts/:postId/targets/:targetId/retry', async (req, res) => ok(res, await posts.retry(...who(req), req.params.postId, req.params.targetId)));
router.post('/posts/:postId/unschedule', async (req, res) => ok(res, await posts.unschedule(...who(req), req.params.postId)));
router.post('/posts/:postId/targets/:targetId/outcome', v.body(z.object({
    outcome: z.enum(['published', 'failed']), url: z.string().url().max(500).startsWith('https://').optional(), error: text(300).optional(),
})), async (req, res) => ok(res, await posts.record(...who(req), req.params.postId, req.params.targetId, req.body)));

const queue = z.object({ name: text(80).min(1), slots: z.array(z.object({ day: z.number().int().min(0).max(6), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) })).min(1).max(70) });
router.get('/queues', async (req, res) => ok(res, await posts.queues(...who(req))));
router.post('/queues', v.body(queue), async (req, res) => ok(res, await posts.saveQueue(...who(req), null, req.body), 201));
router.put('/queues/:queueId', v.body(queue), async (req, res) => ok(res, await posts.saveQueue(...who(req), req.params.queueId, req.body)));
router.delete('/queues/:queueId', async (req, res) => { await posts.removeQueue(...who(req), req.params.queueId); ok(res, { deleted: true }); });

router.get('/social-accounts', async (req, res) => ok(res, await posts.profiles(...who(req))));
router.post('/social-accounts', v.body(z.object({ platform: z.string().max(20), handle: text(100).min(1) })), async (req, res) => ok(res, await posts.addProfile(...who(req), req.body), 201));
router.post('/social/:platform/connect', requireVerifiedEmail, async (req, res) => ok(res, await social.begin(req.actor, req.params.ws, req.params.platform)));
router.post('/social-accounts/:profileId/disconnect', async (req, res) => { await social.disconnect(...who(req), req.params.profileId); ok(res, { disconnected: true }); });
router.get('/analytics', v.query(z.object({ days: z.coerce.number().int().min(7).max(90).default(30) })), async (req, res) => ok(res, await analytics.report(...who(req), req.valid)));
router.delete('/social-accounts/:profileId', async (req, res) => { await posts.removeProfile(...who(req), req.params.profileId); ok(res, { deleted: true }); });

router.get('/hashtag-sets', async (req, res) => ok(res, await posts.hashtagSets(...who(req))));
router.post('/hashtag-sets', v.body(z.object({ name: text(60).min(1), tags: tags.min(1) })), async (req, res) => ok(res, await posts.saveHashtagSet(...who(req), req.body), 201));
router.delete('/hashtag-sets/:setId', async (req, res) => { await posts.removeHashtagSet(...who(req), req.params.setId); ok(res, { deleted: true }); });

// ---- AI writing -----------------------------------------------------------------------------
const copyRequest = z.object({
    action: z.enum(Object.keys(copy.ACTIONS)), brief: text(4000).optional(), text: text(8000).optional(), brandId: maybeId,
    platform: z.string().max(20).optional(), platforms: z.array(z.string().max(20)).max(10).optional(), language: text(40).min(2).optional(),
    tone: text(120).optional(), media: z.enum(['image', 'video', 'audio', '3d']).optional(), count: z.number().int().min(1).max(8).optional(),
    mode: z.enum(['auto', 'best_quality', 'lowest_cost']).optional(), model: z.string().max(80).optional(), maxCredits: z.number().int().min(1).max(1_000_000).optional(),
}).strict();
router.post('/copy/estimate', v.body(copyRequest), async (req, res) => ok(res, await copy.estimate(req.actor, req.params.ws, req.body)));
router.post('/copy', requireVerifiedEmail, generateLimiter(), v.body(copyRequest), async (req, res) => {
    const { result, replayed } = await copy.start(req.actor, req.params.ws, req.body, { idempotencyKey: req.get('Idempotency-Key') || null });
    ok(res, result, replayed ? 200 : 202);
});
router.get('/copy/:copyId', async (req, res) => ok(res, await copy.get(req.actor.userId, req.params.ws, req.params.copyId)));

// ---- workflows ------------------------------------------------------------------------------
const stepSchema = z.object({
    key: z.string().max(30), type: z.string().max(30), name: text(80).optional(), config: z.record(z.unknown()).default({}),
    when: z.object({ ref: z.string().max(60), op: z.string().max(20), value: text(200).optional() }).nullable().optional(),
});
const definition = z.object({
    inputs: z.array(z.object({ key: z.string().max(30), label: text(80), type: z.string().max(10) })).max(8).default([]),
    steps: z.array(stepSchema).max(12),
});
const workflow = z.object({ name: text(100).min(1), description: text(500).nullable().optional(), definition });

router.get('/workflow-templates', async (req, res) => ok(res, workflows.templates()));
router.get('/workflows', async (req, res) => ok(res, await workflows.list(...who(req))));
router.post('/workflows', v.body(workflow), async (req, res) => ok(res, await workflows.save(...who(req), null, req.body), 201));
router.post('/workflows/estimate', v.body(z.object({ definition })), async (req, res) => ok(res, await workflows.estimate(req.body.definition)));
router.get('/workflows/:workflowId', async (req, res) => ok(res, await workflows.get(...who(req), req.params.workflowId)));
router.patch('/workflows/:workflowId', v.body(workflow.partial().extend({ revision: z.number().int().optional() })), async (req, res) => ok(res, await workflows.save(...who(req), req.params.workflowId, req.body)));
router.delete('/workflows/:workflowId', async (req, res) => { await workflows.remove(...who(req), req.params.workflowId); ok(res, { deleted: true }); });
router.post('/workflows/:workflowId/runs', requireVerifiedEmail, generateLimiter(), v.body(z.object({ inputs: z.record(z.string().max(5000)).default({}), maxCredits: z.number().int().min(0).max(10_000_000).nullable().optional() })),
    async (req, res) => ok(res, await workflows.start(...who(req), req.params.workflowId, req.body), 202));
const schedule = z.object({
    frequency: z.enum(['daily', 'weekly']), day: z.number().int().min(0).max(6).nullable().optional(), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    inputs: z.record(z.string().max(5000)).default({}), maxCredits: z.number().int().min(0).max(10_000_000), active: z.boolean().optional(),
}).strict();
router.get('/workflows/:workflowId/schedules', async (req, res) => ok(res, await schedules.list(...who(req), req.params.workflowId)));
router.post('/workflows/:workflowId/schedules', requireVerifiedEmail, v.body(schedule), async (req, res) => ok(res, await schedules.create(...who(req), req.params.workflowId, req.body), 201));
router.patch('/schedules/:scheduleId', v.body(z.object({ active: z.boolean() }).strict()), async (req, res) => ok(res, await schedules.setActive(...who(req), req.params.scheduleId, req.body.active)));
router.delete('/schedules/:scheduleId', async (req, res) => { await schedules.remove(...who(req), req.params.scheduleId); ok(res, { deleted: true }); });
router.get('/runs', v.query(z.object({ workflowId: uuid.optional(), limit: z.coerce.number().int().min(1).max(100).default(30) })), async (req, res) => ok(res, await workflows.runs(...who(req), req.valid)));
router.get('/runs/:runId', async (req, res) => ok(res, await workflows.getRun(...who(req), req.params.runId)));
router.post('/runs/:runId/approve', v.body(z.object({ approved: z.boolean() })), async (req, res) => ok(res, await workflows.approve(...who(req), req.params.runId, req.body.approved)));
router.post('/runs/:runId/retry', requireVerifiedEmail, generateLimiter(), async (req, res) => ok(res, await workflows.retry(...who(req), req.params.runId)));
router.post('/runs/:runId/cancel', async (req, res) => ok(res, await workflows.cancel(...who(req), req.params.runId)));

// The developer API accepts the same shapes.
router.schemas = { post, copyRequest, runBody: z.object({ inputs: z.record(z.string().max(5000)).default({}), maxCredits: z.number().int().min(0).max(10_000_000).nullable().optional() }) };

module.exports = router;
