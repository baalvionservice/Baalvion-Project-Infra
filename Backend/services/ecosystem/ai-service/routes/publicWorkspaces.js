'use strict';
// /api/v1/workspaces: teams, library, brands, posts, writing, figures and workflows with an API
// key. The key acts as its owner, so membership and roles apply exactly as on screen, and each
// route also needs the matching permission on the key.
const express = require('express');
const { z } = require('zod');
const v = require('../middleware/validate');
const { requireScope } = require('../middleware/apiKey');
const { ok } = require('../utils/respond');
const workspaces = require('../service/workspaces');
const content = require('../service/content');
const brands = require('../service/brands');
const posts = require('../service/posts');
const analytics = require('../service/analytics');
const copy = require('../service/copy');
const workflows = require('../service/workflows');
const { post, copyRequest, runBody } = require('./studio').schemas;

const router = express.Router();
const uuid = z.string().uuid();
const read = requireScope('content', 'workflows');
const write = requireScope('content');
const publish = requireScope('publish');
const run = requireScope('workflows');
const who = (req) => [req.actor.userId, req.params.ws];

for (const name of ['postId', 'workflowId', 'runId', 'copyId']) {
    router.param(name, (req, res, next, value) => (uuid.safeParse(value).success ? next() : res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Not found.' } })));
}

router.get('/', requireScope('content', 'workflows', 'publish'), async (req, res) => ok(res, await workspaces.list(req.actor.userId)));
// Membership first, whatever the route does.
router.use('/:ws', async (req, res, next) => {
    await workspaces.access(req.actor.userId, req.params.ws, 'read');
    next();
});

// Teams can be read with a key; inviting and removing people is done on screen.
router.get('/:ws', read, async (req, res) => ok(res, workspaces.present(await workspaces.access(...who(req)))));
router.get('/:ws/members', write, async (req, res) => ok(res, await workspaces.members(...who(req))));
router.get('/:ws/dashboard', write, async (req, res) => ok(res, await workspaces.dashboard(...who(req))));
router.get('/:ws/activity', write, async (req, res) => ok(res, await workspaces.activity(...who(req))));

router.get('/:ws/files', read, v.query(z.object({ kind: z.enum(['image', 'video', 'audio']).optional(), limit: z.coerce.number().int().min(1).max(100).default(50), before: z.string().datetime().optional() })),
    async (req, res) => ok(res, await content.list(req.actor.userId, req.params.ws, req.valid)));
router.post('/:ws/files', write, async (req, res) => ok(res, await content.upload(req.actor.userId, req.params.ws, req, {}), 201));
router.get('/:ws/brands', read, async (req, res) => ok(res, await brands.list(...who(req))));
router.get('/:ws/social-accounts', read, async (req, res) => ok(res, await posts.profiles(...who(req))));
router.get('/:ws/analytics', read, v.query(z.object({ days: z.coerce.number().int().min(7).max(90).default(30) })), async (req, res) => ok(res, await analytics.report(req.actor.userId, req.params.ws, req.valid)));

router.get('/:ws/posts', read, v.query(z.object({ status: z.enum(['draft', 'scheduled', 'due', 'published', 'failed', 'canceled']).optional(), limit: z.coerce.number().int().min(1).max(100).default(50) })),
    async (req, res) => ok(res, await posts.list(req.actor.userId, req.params.ws, req.valid)));
router.post('/:ws/posts', write, v.body(post), async (req, res) => ok(res, await posts.create(...who(req), req.body), 201));
router.get('/:ws/posts/:postId', read, async (req, res) => ok(res, await posts.get(...who(req), req.params.postId)));
router.patch('/:ws/posts/:postId', write, v.body(post.partial().extend({ revision: z.number().int().optional() })), async (req, res) => ok(res, await posts.update(...who(req), req.params.postId, req.body)));
router.delete('/:ws/posts/:postId', write, async (req, res) => { await posts.remove(...who(req), req.params.postId); ok(res, { deleted: true }); });
router.post('/:ws/posts/:postId/schedule', publish, v.body(z.object({ at: z.string().datetime() })), async (req, res) => ok(res, await posts.schedule(...who(req), req.params.postId, req.body)));
router.post('/:ws/posts/:postId/unschedule', publish, async (req, res) => ok(res, await posts.unschedule(...who(req), req.params.postId)));

router.post('/:ws/copy', requireScope('generate'), v.body(copyRequest), async (req, res) => {
    const { result, replayed } = await copy.start(req.actor, req.params.ws, req.body, { idempotencyKey: req.get('Idempotency-Key') || null, apiKeyId: req.actor.apiKeyId });
    res.locals.jobId = result.id;
    ok(res, result, replayed ? 200 : 202);
});
router.get('/:ws/copy/:copyId', requireScope('generate'), async (req, res) => ok(res, await copy.get(...who(req), req.params.copyId)));

router.get('/:ws/workflows', run, async (req, res) => ok(res, await workflows.list(...who(req))));
router.get('/:ws/workflows/:workflowId', run, async (req, res) => ok(res, await workflows.get(...who(req), req.params.workflowId)));
// A workflow can schedule a post, so one that does needs the publishing permission as well.
router.post('/:ws/workflows/:workflowId/runs', run, v.body(runBody), async (req, res) => {
    const f = await workflows.get(...who(req), req.params.workflowId);
    if (f.definition.steps.some((s) => s.type === 'publish_post' || s.type === 'queue_post') && !req.actor.scopes.includes('publish')) {
        return res.status(403).json({ success: false, error: { code: 'KEY_SCOPE', message: 'This workflow schedules posts, so the API key also needs the "publish" permission.' } });
    }
    return ok(res, await workflows.start(...who(req), req.params.workflowId, { ...req.body, apiKeyId: req.actor.apiKeyId }), 202);
});
router.get('/:ws/runs', run, v.query(z.object({ workflowId: uuid.optional(), limit: z.coerce.number().int().min(1).max(100).default(30) })), async (req, res) => ok(res, await workflows.runs(req.actor.userId, req.params.ws, req.valid)));
router.get('/:ws/runs/:runId', run, async (req, res) => ok(res, await workflows.getRun(...who(req), req.params.runId)));
router.post('/:ws/runs/:runId/approve', run, v.body(z.object({ approved: z.boolean() })), async (req, res) => ok(res, await workflows.approve(...who(req), req.params.runId, req.body.approved)));
router.post('/:ws/runs/:runId/cancel', run, async (req, res) => ok(res, await workflows.cancel(...who(req), req.params.runId)));

module.exports = router;
