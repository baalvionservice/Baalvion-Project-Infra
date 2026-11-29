'use strict';
// Reached through the auth-gateway BFF (/api/ai/v1/* -> /v1/*). Ordered by trust boundary:
// public reads, signed-in user, then staff.
const express = require('express');
const { z } = require('zod');
const config = require('../config/appConfig');
const { requireAuth, requireVerifiedEmail, requireRole } = require('../middleware/auth');
const { generateLimiter } = require('../middleware/rateLimit');
const v = require('../middleware/validate');
const { ok } = require('../utils/respond');
const catalog = require('../registry/catalog');
const jobs = require('../service/jobs');
const wallet = require('../service/wallet');
const users = require('../service/users');
const library = require('../service/library');
const developer = require('../service/developer');
const engagement = require('../service/engagement');
const admin = require('../service/admin');
const billing = require('../billing/service');
const db = require('../db/pool');

const router = express.Router();
const uuid = z.string().uuid();
const idParam = (name = 'id') => (req, res, next) => (uuid.safeParse(req.params[name]).success ? next() : res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Not found.' } }));

// ---- public ------------------------------------------------------------------------------

router.get('/catalog/models', async (req, res) => ok(res, await catalog.list()));
router.get('/catalog/models/:id', async (req, res) => ok(res, await catalog.describeOne(req.params.id)));
router.get('/billing/catalogue', async (req, res) => ok(res, await billing.catalogue()));

// ---- signed in ---------------------------------------------------------------------------

router.get('/me', requireAuth, async (req, res) => {
    const free = await users.ensureFreeGrant(req.actor.userId, req.actor.emailVerified);
    const [w, sub, unread] = await Promise.all([
        wallet.summary(db, req.actor.userId),
        users.activeSubscription(db, req.actor.userId),
        db.query('SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL', [req.actor.userId]),
    ]);
    ok(res, {
        userId: req.actor.userId,
        roles: req.actor.roles,
        emailVerified: req.actor.emailVerified ?? null,
        freeGrant: free,
        credits: w,
        subscription: sub ? {
            plan: sub.plan_code, planName: sub.plan_name, status: sub.status, currentPeriodEnd: sub.current_period_end, cancelAtPeriodEnd: sub.cancel_at_period_end,
        } : { plan: 'free', planName: 'Free', status: 'active' },
        unreadNotifications: unread.rows[0].n,
    });
});

router.get('/me/overview', requireAuth, async (req, res) => {
    const uid = req.actor.userId;
    const [w, recent, { rows: [stats] }] = await Promise.all([
        wallet.summary(db, uid),
        jobs.list(uid, { limit: 8 }),
        db.query(
            `SELECT COUNT(*) FILTER (WHERE status = 'succeeded')::int AS succeeded,
                    COUNT(*) FILTER (WHERE status IN ('queued','submitted','running'))::int AS active,
                    COALESCE(SUM(charged_credits) FILTER (WHERE created_at > now() - interval '30 days'), 0)::int AS credits_30d,
                    COUNT(*) FILTER (WHERE category = 'image' AND status = 'succeeded')::int AS images,
                    COUNT(*) FILTER (WHERE category = 'video' AND status = 'succeeded')::int AS videos,
                    COUNT(*) FILTER (WHERE category = 'audio' AND status = 'succeeded')::int AS audio,
                    COUNT(*) FILTER (WHERE category = '3d' AND status = 'succeeded')::int AS models3d
             FROM generation_jobs WHERE user_id = $1`,
            [uid],
        ),
    ]);
    ok(res, { credits: w, recent: recent.items, stats });
});

const estimateBody = z.object({ modelId: z.string().min(1).max(80), params: z.record(z.unknown()).default({}) });
router.post('/generations/estimate', requireAuth, v.body(estimateBody), async (req, res) => {
    ok(res, await jobs.estimate(req.actor.userId, req.body.modelId, req.body.params));
});

const createBody = estimateBody.extend({
    projectId: z.string().uuid().nullable().optional(),
    idempotencyKey: z.string().min(8).max(100).optional(),
});
router.post('/generations', requireAuth, requireVerifiedEmail, generateLimiter(), v.body(createBody), async (req, res) => {
    const key = req.body.idempotencyKey || req.get('Idempotency-Key') || null;
    const { job, replayed } = await jobs.create(req.actor, { ...req.body, idempotencyKey: key });
    ok(res, jobs.present(job), replayed ? 200 : 202);
});

const listQuery = z.object({
    category: z.enum(['image', 'video', 'audio', '3d']).optional(),
    status: z.enum(['queued', 'submitted', 'running', 'succeeded', 'failed', 'canceled']).optional(),
    projectId: z.string().uuid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(24),
    before: z.string().datetime().optional(),
});
router.get('/generations', requireAuth, v.query(listQuery), async (req, res) => ok(res, await jobs.list(req.actor.userId, req.valid)));
router.get('/generations/:id', requireAuth, idParam(), async (req, res) => ok(res, await jobs.get(req.actor.userId, req.params.id)));
router.post('/generations/:id/cancel', requireAuth, idParam(), async (req, res) => ok(res, await jobs.cancel(req.actor.userId, req.params.id)));

// Raw body upload: the file is the request body, its name in X-Filename. No multipart parser,
// no temp files; the bytes are sniffed before anything is stored.
router.post('/uploads', requireAuth, requireVerifiedEmail, express.raw({ type: () => true, limit: config.storage.maxUploadBytes }), async (req, res) => {
    ok(res, await library.upload(req.actor.userId, req.body, req.get('X-Filename')), 201);
});
router.get('/uploads', requireAuth, v.query(z.object({ kind: z.enum(['image', 'audio']).optional() })), async (req, res) => ok(res, await library.listUploads(req.actor.userId, req.valid.kind)));

router.get('/projects', requireAuth, async (req, res) => ok(res, await library.listProjects(req.actor.userId)));
const projectBody = z.object({ name: z.string().trim().min(1).max(120), description: z.string().trim().max(1000).optional() });
router.post('/projects', requireAuth, v.body(projectBody), async (req, res) => ok(res, await library.createProject(req.actor.userId, req.body), 201));
router.get('/projects/:id', requireAuth, idParam(), async (req, res) => ok(res, await library.getProject(req.actor.userId, req.params.id)));
router.patch('/projects/:id', requireAuth, idParam(), v.body(projectBody.partial()), async (req, res) => ok(res, await library.updateProject(req.actor.userId, req.params.id, req.body)));
router.delete('/projects/:id', requireAuth, idParam(), async (req, res) => { await library.deleteProject(req.actor.userId, req.params.id); ok(res, { deleted: true }); });
router.post('/projects/:id/items', requireAuth, idParam(), v.body(z.object({ outputId: z.string().uuid() })), async (req, res) => {
    await library.addToProject(req.actor.userId, req.params.id, req.body.outputId);
    ok(res, { added: true });
});
router.delete('/projects/:id/items/:outputId', requireAuth, idParam(), idParam('outputId'), async (req, res) => {
    await library.removeFromProject(req.actor.userId, req.params.id, req.params.outputId);
    ok(res, { removed: true });
});

router.get('/favorites', requireAuth, async (req, res) => ok(res, await library.listFavorites(req.actor.userId)));
router.get('/favorites/ids', requireAuth, async (req, res) => ok(res, await library.favoriteIds(req.actor.userId)));
router.put('/favorites/:outputId', requireAuth, idParam('outputId'), async (req, res) => { await library.setFavorite(req.actor.userId, req.params.outputId, true); ok(res, { favorite: true }); });
router.delete('/favorites/:outputId', requireAuth, idParam('outputId'), async (req, res) => { await library.setFavorite(req.actor.userId, req.params.outputId, false); ok(res, { favorite: false }); });
router.delete('/outputs/:id', requireAuth, idParam(), async (req, res) => { await library.deleteOutput(req.actor.userId, req.params.id); ok(res, { deleted: true }); });

router.get('/credits', requireAuth, async (req, res) => ok(res, await wallet.summary(db, req.actor.userId)));
router.get('/credits/history', requireAuth, v.query(z.object({ before: z.string().regex(/^\d+$/).optional() })), async (req, res) => ok(res, await engagement.creditHistory(req.actor.userId, req.valid)));
router.post('/credits/redeem', requireAuth, requireVerifiedEmail, v.body(z.object({ code: z.string().min(3).max(40) })), async (req, res) => ok(res, await engagement.redeemCoupon(req.actor.userId, req.body.code)));

router.get('/billing/history', requireAuth, async (req, res) => ok(res, await billing.history(req.actor.userId)));
router.post('/billing/packs/checkout', requireAuth, requireVerifiedEmail, v.body(z.object({ pack: z.string().min(1).max(40) })), async (req, res) => ok(res, await billing.startPackCheckout(req.actor, req.body.pack), 201));
router.post('/billing/packs/confirm', requireAuth, v.body(z.object({
    orderId: z.string().min(1).max(64), paymentId: z.string().min(1).max(64), signature: z.string().regex(/^[0-9a-f]{64}$/),
})), async (req, res) => ok(res, await billing.confirmPackCheckout(req.actor, req.body)));
router.post('/billing/subscription', requireAuth, requireVerifiedEmail, v.body(z.object({ plan: z.string().min(1).max(40) })), async (req, res) => ok(res, await billing.startSubscription(req.actor, req.body.plan), 201));
router.post('/billing/subscription/confirm', requireAuth, v.body(z.object({
    subscriptionId: z.string().min(1).max(64), paymentId: z.string().min(1).max(64), signature: z.string().regex(/^[0-9a-f]{64}$/),
})), async (req, res) => ok(res, await billing.confirmSubscription(req.actor, req.body)));
router.post('/billing/subscription/cancel', requireAuth, async (req, res) => ok(res, await billing.cancelSubscription(req.actor)));

router.get('/notifications', requireAuth, async (req, res) => ok(res, await engagement.notifications(req.actor.userId)));
router.post('/notifications/read', requireAuth, v.body(z.object({ ids: z.union([z.literal('all'), z.array(z.string().uuid()).max(100)]) })), async (req, res) => {
    await engagement.markRead(req.actor.userId, req.body.ids);
    ok(res, { read: true });
});

router.get('/developer/keys', requireAuth, async (req, res) => ok(res, await developer.listKeys(req.actor.userId)));
router.post('/developer/keys', requireAuth, requireVerifiedEmail, v.body(z.object({ name: z.string().trim().min(1).max(80) })), async (req, res) => ok(res, await developer.createKey(req.actor.userId, req.body.name), 201));
router.delete('/developer/keys/:id', requireAuth, idParam(), async (req, res) => { await developer.revokeKey(req.actor.userId, req.params.id); ok(res, { revoked: true }); });
router.get('/developer/usage', requireAuth, async (req, res) => ok(res, await developer.usage(req.actor.userId)));
router.get('/developer/webhooks', requireAuth, async (req, res) => ok(res, await developer.listWebhooks(req.actor.userId)));
router.post('/developer/webhooks', requireAuth, requireVerifiedEmail, v.body(z.object({ url: z.string().url().max(500) })), async (req, res) => ok(res, await developer.createWebhook(req.actor.userId, req.body.url), 201));
router.delete('/developer/webhooks/:id', requireAuth, idParam(), async (req, res) => { await developer.deleteWebhook(req.actor.userId, req.params.id); ok(res, { deleted: true }); });

// ---- staff -------------------------------------------------------------------------------

const staff = express.Router();
staff.use(requireAuth);
const finance = requireRole('finance');
const support = requireRole('support', 'finance', 'moderator');
const moderator = requireRole('moderator');
const adminOnly = requireRole();

staff.get('/overview', support, async (req, res) => ok(res, await admin.overview()));
staff.get('/health', support, async (req, res) => ok(res, await admin.systemHealth()));
staff.get('/revenue', finance, v.query(z.object({ days: z.coerce.number().int().min(1).max(365).default(30) })), async (req, res) => ok(res, await admin.revenueSeries(req.valid.days)));
staff.get('/costs', finance, v.query(z.object({ days: z.coerce.number().int().min(1).max(365).default(30) })), async (req, res) => ok(res, await admin.providerCosts(req.valid.days)));

staff.get('/users', support, v.query(z.object({ q: z.string().max(100).optional(), offset: z.coerce.number().int().min(0).default(0) })), async (req, res) => ok(res, await admin.listUsers(req.valid)));
staff.get('/users/:id', support, idParam(), async (req, res) => ok(res, await admin.userDetail(req.params.id)));
staff.post('/users/:id/status', adminOnly, idParam(), v.body(z.object({ status: z.enum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED']), reason: z.string().trim().min(3).max(500) })), async (req, res) => {
    await admin.setUserStatus(req.actor.userId, req.params.id, req.body.status, req.body.reason);
    ok(res, { status: req.body.status });
});
staff.post('/users/:id/roles', adminOnly, idParam(), v.body(z.object({ role: z.enum(['admin', 'finance', 'support', 'moderator']), grant: z.boolean() })), async (req, res) => {
    await admin.setRole(req.actor.userId, req.params.id, req.body.role, req.body.grant);
    ok(res, { role: req.body.role, granted: req.body.grant });
});
staff.post('/users/:id/credits', finance, idParam(), v.body(z.object({
    delta: z.number().int().refine((n) => n !== 0 && Math.abs(n) <= 1_000_000, 'Between -1,000,000 and 1,000,000, not zero.'),
    reason: z.string().trim().min(3).max(500),
    idempotencyKey: z.string().min(8).max(100),
    validDays: z.number().int().min(1).max(730).optional(),
})), async (req, res) => ok(res, await admin.adjustCredits(req.actor.userId, req.params.id, req.body)));

staff.get('/jobs', support, v.query(z.object({ status: z.string().max(20).optional(), modelId: z.string().max(80).optional() })), async (req, res) => ok(res, await admin.listJobs(req.valid)));
staff.get('/queue', support, async (req, res) => ok(res, await admin.queueHealth()));

staff.get('/models', adminOnly, async (req, res) => ok(res, await admin.models()));
staff.patch('/models/:id', adminOnly, v.body(z.object({ enabled: z.boolean().nullable().optional(), creditsOverride: z.number().int().min(1).max(100_000).nullable().optional() })), async (req, res) => {
    await admin.updateModel(req.actor.userId, req.params.id, req.body);
    ok(res, { updated: true });
});
staff.get('/providers', adminOnly, async (req, res) => ok(res, await admin.providerStatus()));
staff.patch('/providers/:name', adminOnly, v.body(z.object({ enabled: z.boolean().optional(), maxInflight: z.number().int().min(1).max(500).optional() })), async (req, res) => {
    await admin.updateProvider(req.actor.userId, req.params.name, req.body);
    ok(res, { updated: true });
});
staff.get('/settings', adminOnly, async (req, res) => ok(res, await require('../service/settings').all()));
staff.patch('/settings', adminOnly, v.body(z.object({
    credit_cost_basis_usd_micros: z.number().int().min(100).max(1_000_000).optional(),
    promotional_credit_valid_days: z.number().int().min(1).max(730).optional(),
    generation_enabled: z.boolean().optional(),
    signup_open: z.boolean().optional(),
}).strict()), async (req, res) => ok(res, await admin.updateSettings(req.actor.userId, req.body)));

staff.get('/plans', finance, async (req, res) => ok(res, await admin.plans()));
staff.patch('/plans/:code', finance, v.body(z.object({
    name: z.string().trim().min(1).max(60).optional(),
    priceMinor: z.number().int().min(0).optional(),
    monthlyCredits: z.number().int().min(0).max(10_000_000).optional(),
    razorpayPlanId: z.string().trim().max(60).nullable().optional(),
    active: z.boolean().optional(),
    features: z.array(z.string().trim().min(1).max(120)).max(12).optional(),
})), async (req, res) => { await admin.updatePlan(req.actor.userId, req.params.code, req.body); ok(res, { updated: true }); });
staff.patch('/packs/:code', finance, v.body(z.object({
    name: z.string().trim().min(1).max(60).optional(),
    credits: z.number().int().min(1).optional(),
    priceMinor: z.number().int().min(100).optional(),
    validDays: z.number().int().min(1).max(3650).nullable().optional(),
    active: z.boolean().optional(),
})), async (req, res) => { await admin.updatePack(req.actor.userId, req.params.code, req.body); ok(res, { updated: true }); });

staff.get('/payments', finance, v.query(z.object({ status: z.string().max(20).optional() })), async (req, res) => ok(res, await admin.listPayments(req.valid)));
staff.post('/payments/:id/refund', finance, idParam(), v.body(z.object({ amountMinor: z.number().int().min(1).optional(), reason: z.string().trim().min(3).max(200) })), async (req, res) => {
    ok(res, await billing.adminRefund(req.actor.userId, req.params.id, req.body.amountMinor, req.body.reason));
});
staff.get('/subscriptions', finance, v.query(z.object({ status: z.string().max(20).optional() })), async (req, res) => ok(res, await admin.listSubscriptions(req.valid)));

staff.get('/coupons', finance, async (req, res) => ok(res, await admin.listCoupons()));
staff.post('/coupons', finance, v.body(z.object({
    code: z.string().trim().regex(/^[A-Za-z0-9_-]{3,40}$/),
    credits: z.number().int().min(1).max(100_000),
    validDays: z.number().int().min(1).max(730).optional(),
    maxRedemptions: z.number().int().min(1).optional(),
    expiresAt: z.string().datetime().optional(),
})), async (req, res) => { await admin.createCoupon(req.actor.userId, req.body); ok(res, { created: true }, 201); });
staff.post('/coupons/:code/active', finance, v.body(z.object({ active: z.boolean() })), async (req, res) => {
    await admin.setCouponActive(req.actor.userId, req.params.code, req.body.active);
    ok(res, { active: req.body.active });
});

staff.get('/moderation/outputs', moderator, v.query(z.object({ kind: z.enum(['image', 'video', 'audio', 'model3d', 'text']).optional() })), async (req, res) => ok(res, await admin.recentOutputs(req.valid)));
staff.post('/moderation/outputs/:id/remove', moderator, idParam(), v.body(z.object({ reason: z.string().trim().min(3).max(500) })), async (req, res) => {
    await admin.removeOutput(req.actor.userId, req.params.id, req.body.reason);
    ok(res, { removed: true });
});
staff.get('/audit', adminOnly, v.query(z.object({ before: z.coerce.number().int().optional() })), async (req, res) => ok(res, await admin.auditLog(req.valid)));

router.use('/admin', staff);

module.exports = router;
