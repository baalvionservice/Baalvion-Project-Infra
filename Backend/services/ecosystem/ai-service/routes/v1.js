'use strict';
// Reached through the auth-gateway BFF (/api/ai/v1/* -> /v1/*). Ordered by trust boundary:
// public reads, signed-in user, then staff.
const express = require('express');
const { z } = require('zod');
const { requireAuth, requireVerifiedEmail, requireRole } = require('../middleware/auth');
const { generateLimiter, uploadLimiter, couponLimiter } = require('../middleware/rateLimit');
const v = require('../middleware/validate');
const { ok } = require('../utils/respond');
const catalog = require('../registry/catalog');
const jobs = require('../service/jobs');
const selection = require('../service/selection');
const home = require('../service/home');
const wallet = require('../service/wallet');
const users = require('../service/users');
const library = require('../service/library');
const files = require('../service/files');
const moderation = require('../service/moderation');
const developer = require('../service/developer');
const abuse = require('../service/abuse');
const { requireDeveloperApi } = require('../middleware/developerApi');
const engagement = require('../service/engagement');
const admin = require('../service/admin');
const reports = require('../service/reports');
const providerStore = require('../service/providers');
const social = require('../service/social');
const privacy = require('../service/privacy');
const receipts = require('../service/receipts');
const billing = require('../billing/service');
const billingSetup = require('../billing/setup');
const international = require('../billing/international');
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
    ok(res, { credits: w, recent: recent.items, stats, ...(await home.summary(uid)) });
});

const estimateBody = z.object({ modelId: z.string().min(1).max(80), params: z.record(z.unknown()).default({}), provider: z.string().max(40).optional() });
router.post('/generations/estimate', requireAuth, v.body(estimateBody), async (req, res) => {
    ok(res, await jobs.estimate(req.actor, req.body.modelId, req.body.params, { provider: req.body.provider }));
});

const settingsValues = z.record(z.unknown()).default({});
const selectBody = z.object({
    task: z.string().min(1).max(40), mode: z.enum(selection.MODES).optional(),
    maxCredits: z.number().int().min(1).max(1_000_000).nullable().optional(), params: settingsValues,
});
router.post('/models/select', requireAuth, v.body(selectBody), async (req, res) => {
    ok(res, await selection.recommend(req.actor.userId, { ...req.body, channel: 'app', resolveMedia: (m, p) => jobs.resolveMedia(req.actor.userId, m, p) }));
});
router.get('/preferences', requireAuth, async (req, res) => ok(res, await selection.preferences(req.actor.userId)));
router.put('/preferences', requireAuth, v.body(z.object({
    mode: z.enum(selection.MODES), maxCredits: z.number().int().min(1).max(1_000_000).nullable().optional(),
    excludedProviders: z.array(z.string().max(40)).max(20).optional(),
})), async (req, res) => ok(res, await selection.savePreferences(req.actor.userId, req.body)));

const createBody = estimateBody.extend({
    task: z.string().min(1).max(40).optional(),
    mode: z.enum(selection.MODES).optional(),
    maxCredits: z.number().int().min(1).max(1_000_000).optional(),
    workspaceId: z.string().uuid().optional(),
    projectId: z.string().uuid().nullable().optional(),
    idempotencyKey: z.string().min(8).max(100).optional(),
});
router.post('/generations', requireAuth, requireVerifiedEmail, generateLimiter(), v.body(createBody), async (req, res) => {
    const key = req.body.idempotencyKey || req.get('Idempotency-Key') || null;
    const { job, replayed } = await jobs.create(req.actor, { ...req.body, idempotencyKey: key });
    ok(res, await jobs.view(job), replayed ? 200 : 202);
});

const listQuery = z.object({
    category: z.enum(['image', 'video', 'audio', '3d', 'text']).optional(),
    status: z.enum(['queued', 'submitted', 'running', 'succeeded', 'failed', 'canceled']).optional(),
    projectId: z.string().uuid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(24),
    before: z.string().datetime().optional(),
});
router.get('/generations', requireAuth, v.query(listQuery), async (req, res) => ok(res, await jobs.list(req.actor.userId, req.valid)));
router.get('/prompts', requireAuth, v.query(z.object({ category: z.enum(['image', 'video', 'audio', '3d']).optional() })), async (req, res) => ok(res, await jobs.recentPrompts(req.actor.userId, req.valid)));
router.get('/generations/:id', requireAuth, idParam(), async (req, res) => ok(res, await jobs.get(req.actor.userId, req.params.id)));
router.post('/generations/:id/cancel', requireAuth, idParam(), async (req, res) => ok(res, await jobs.cancel(req.actor.userId, req.params.id)));

// The request body is the file and X-Filename its name: no multipart parser. It is streamed to
// disk, identified from its bytes and checked before anything is kept.
router.post('/uploads', requireAuth, requireVerifiedEmail, uploadLimiter(), async (req, res) => ok(res, await files.upload(req.actor.userId, req), 201));
router.get('/uploads', requireAuth, v.query(z.object({ kind: z.enum(['image', 'audio', 'video']).optional() })), async (req, res) => ok(res, await files.list(req.actor.userId, req.valid)));
router.get('/uploads/usage', requireAuth, async (req, res) => ok(res, await files.usage(req.actor.userId)));
router.delete('/uploads/:id', requireAuth, idParam(), async (req, res) => { await files.remove(req.actor.userId, req.params.id); ok(res, { deleted: true }); });
router.post('/reports', requireAuth, v.body(z.object({ targetType: z.enum(['output', 'upload']), targetId: uuid, reason: z.string().trim().min(3).max(500) })), async (req, res) => {
    await moderation.report(req.actor.userId, req.body, library.canSee);
    ok(res, { reported: true }, 201);
});

router.get('/projects', requireAuth, async (req, res) => ok(res, await library.listProjects(req.actor.userId)));
const projectBody = z.object({ name: z.string().trim().min(1).max(120), description: z.string().trim().max(1000).optional(), workspaceId: z.string().uuid().optional() });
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

router.get('/me/usage', requireAuth, v.query(z.object({ days: z.coerce.number().int().min(7).max(90).default(30) })), async (req, res) => ok(res, await engagement.usage(req.actor.userId, req.valid.days)));

// Data-protection rights. The export is a JSON document with day-long download links; erasure
// needs the exact confirmation phrase so it can never be triggered by a stray click or script.
router.get('/me/export', requireAuth, async (req, res) => {
    if (!(await privacy.exportAllowed(req.actor.userId))) {
        return res.status(429).json({ success: false, error: { code: 'EXPORT_RATE_LIMITED', message: 'You requested an export in the last ten minutes. Please wait and try again.' } });
    }
    const data = await privacy.exportData(req.actor.userId);
    res.set('Content-Disposition', `attachment; filename="baalvion-ai-data-${new Date().toISOString().slice(0, 10)}.json"`);
    return res.json(data);
});
router.post('/me/erase', requireAuth, v.body(z.object({ confirm: z.literal('DELETE MY DATA') })), async (req, res) => ok(res, await privacy.erase(req.actor.userId)));

router.get('/billing/profile', requireAuth, async (req, res) => ok(res, await receipts.getProfile(req.actor.userId)));
router.put('/billing/profile', requireAuth, v.body(z.object({
    legalName: z.string().trim().max(200).optional().or(z.literal('')),
    gstin: z.string().trim().toUpperCase().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Not a valid GSTIN.').optional().or(z.literal('')),
    address: z.string().trim().max(500).optional().or(z.literal('')),
    stateCode: z.string().regex(/^[0-9]{2}$/).optional().or(z.literal('')),
})), async (req, res) => ok(res, await receipts.setProfile(req.actor.userId, req.body)));
router.get('/billing/payments/:id/receipt', requireAuth, idParam(), async (req, res) => {
    const { number, pdf } = await receipts.pdfFor(req.params.id, { userId: req.actor.userId });
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${number.replace(/\//g, '-')}.pdf"`, 'Cache-Control': 'private, no-store' });
    return res.send(pdf);
});

router.get('/credits', requireAuth, async (req, res) => ok(res, await wallet.summary(db, req.actor.userId)));
router.get('/credits/history', requireAuth, v.query(z.object({ before: z.string().regex(/^\d+$/).optional() })), async (req, res) => ok(res, await engagement.creditHistory(req.actor.userId, req.valid)));
router.post('/credits/redeem', requireAuth, requireVerifiedEmail, couponLimiter(), v.body(z.object({ code: z.string().min(3).max(40) })), async (req, res) => ok(res, await engagement.redeemCoupon(req.actor.userId, req.body.code)));

router.get('/billing/history', requireAuth, async (req, res) => ok(res, await billing.history(req.actor.userId)));
router.post('/billing/packs/checkout', requireAuth, requireVerifiedEmail, v.body(z.object({ pack: z.string().min(1).max(40) })), async (req, res) => ok(res, await billing.startPackCheckout(req.actor, req.body.pack), 201));
router.post('/billing/packs/confirm', requireAuth, v.body(z.object({
    orderId: z.string().min(1).max(64), paymentId: z.string().min(1).max(64), signature: z.string().regex(/^[0-9a-f]{64}$/),
})), async (req, res) => ok(res, await billing.confirmPackCheckout(req.actor, req.body)));
router.post('/billing/paypal/checkout', requireAuth, requireVerifiedEmail, v.body(z.object({ pack: z.string().min(1).max(40) })), async (req, res) => ok(res, await international.start(req.actor, req.body.pack), 201));
router.post('/billing/paypal/confirm', requireAuth, v.body(z.object({ orderId: z.string().regex(/^[A-Z0-9-]{5,64}$/i) })), async (req, res) => ok(res, await international.confirm(req.actor, req.body.orderId)));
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

router.use('/developer', requireDeveloperApi);
router.get('/developer/keys', requireAuth, async (req, res) => ok(res, await developer.listKeys(req.actor.userId)));
const keyRules = { scopes: z.array(z.string()).max(8).optional(), monthlyCreditLimit: z.number().int().min(0).max(100_000_000).nullable().optional() };
router.post('/developer/keys', requireAuth, requireVerifiedEmail, v.body(z.object({ name: z.string().trim().min(1).max(80), ...keyRules })), async (req, res) => ok(res, await developer.createKey(req.actor.userId, req.body.name, req.body), 201));
router.patch('/developer/keys/:id', requireAuth, requireVerifiedEmail, idParam(), v.body(z.object(keyRules).strict()), async (req, res) => { await developer.updateKey(req.actor.userId, req.params.id, req.body); ok(res, { updated: true }); });
router.delete('/developer/keys/:id', requireAuth, idParam(), async (req, res) => { await developer.revokeKey(req.actor.userId, req.params.id); ok(res, { revoked: true }); });
router.get('/developer/usage', requireAuth, async (req, res) => ok(res, await developer.usage(req.actor.userId)));
router.get('/developer/webhooks', requireAuth, async (req, res) => ok(res, await developer.listWebhooks(req.actor.userId)));
router.post('/developer/webhooks', requireAuth, requireVerifiedEmail, v.body(z.object({ url: z.string().url().max(500) })), async (req, res) => ok(res, await developer.createWebhook(req.actor.userId, req.body.url), 201));
router.delete('/developer/webhooks/:id', requireAuth, idParam(), async (req, res) => { await developer.deleteWebhook(req.actor.userId, req.params.id); ok(res, { deleted: true }); });

// ---- staff -------------------------------------------------------------------------------

const staff = express.Router();
staff.use(requireAuth);
const finance = requireRole('finance');
const viewer = requireRole('viewer', 'support', 'finance', 'moderator');
const support = requireRole('support', 'finance', 'moderator');
const moderator = requireRole('moderator');
const adminOnly = requireRole();

staff.get('/overview', viewer, async (req, res) => ok(res, await admin.overview()));
// seenClientIp is what the IP rate limit counts: at deploy it must be the visitor's address.
staff.get('/health', viewer, async (req, res) => ok(res, { ...(await admin.systemHealth()), seenClientIp: req.ip, clientIpUsed: require('../service/abuse').clientIp(req) }));
staff.get('/revenue', finance, v.query(z.object({ days: z.coerce.number().int().min(1).max(365).default(30) })), async (req, res) => ok(res, await admin.revenueSeries(req.valid.days)));
staff.get('/costs', finance, v.query(z.object({ days: z.coerce.number().int().min(1).max(365).default(30) })), async (req, res) => ok(res, await admin.providerCosts(req.valid.days)));

staff.get('/users', support, v.query(z.object({ q: z.string().max(100).optional(), offset: z.coerce.number().int().min(0).default(0) })), async (req, res) => ok(res, await admin.listUsers(req.valid)));
staff.get('/users/:id', support, idParam(), async (req, res) => ok(res, await admin.userDetail(req.params.id)));
staff.post('/users/:id/status', adminOnly, idParam(), v.body(z.object({ status: z.enum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED']), reason: z.string().trim().min(3).max(500) })), async (req, res) => {
    await admin.setUserStatus(req.actor.userId, req.params.id, req.body.status, req.body.reason);
    ok(res, { status: req.body.status });
});
staff.post('/users/:id/credits', finance, idParam(), v.body(z.object({
    delta: z.number().int().refine((n) => n !== 0 && Math.abs(n) <= 1_000_000, 'Between -1,000,000 and 1,000,000, not zero.'),
    reason: z.string().trim().min(3).max(500),
    idempotencyKey: z.string().min(8).max(100),
    validDays: z.number().int().min(1).max(730).optional(),
})), async (req, res) => ok(res, await admin.adjustCredits(req.actor.userId, req.params.id, req.body)));

staff.get('/jobs', support, v.query(z.object({ status: z.string().max(20).optional(), modelId: z.string().max(80).optional() })), async (req, res) => ok(res, await admin.listJobs(req.valid)));
staff.get('/jobs/:id', support, idParam(), async (req, res) => ok(res, await admin.jobDetail(req.params.id, req.actor.userId)));
staff.get('/usage', support, v.query(z.object({ days: z.coerce.number().int().min(7).max(365).default(30) })), async (req, res) => {
    const rows = await admin.usageSeries(req.valid.days);
    // Revenue is finance information; support sees activity only.
    const money = req.actor.roles.some((r) => r === 'admin' || r === 'finance');
    ok(res, money ? rows : rows.map(({ revenueMinor, ...r }) => r));
});
const exportRange = z.object({ from: z.string().datetime(), to: z.string().datetime() })
    .refine((q) => new Date(q.to) > new Date(q.from), 'to must be after from')
    .refine((q) => new Date(q.to) - new Date(q.from) <= 366 * 86_400_000, 'At most one year per export');
const sendCsv = (kind) => async (req, res) => {
    const csv = await admin.exportCsv(kind, req.valid.from, req.valid.to, req.actor.userId);
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="baalvion-ai-${kind}-${req.valid.from.slice(0, 10)}-to-${req.valid.to.slice(0, 10)}.csv"` });
    res.send(`\ufeff${csv}`);
};
staff.get('/exports/payments.csv', finance, v.query(exportRange), sendCsv('payments'));
staff.get('/exports/jobs.csv', support, v.query(exportRange), sendCsv('jobs'));
staff.get('/exports/users.csv', support, v.query(exportRange), sendCsv('users'));
staff.get('/payments/:id/receipt', finance, idParam(), async (req, res) => {
    const { number, pdf } = await receipts.pdfFor(req.params.id);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${number.replace(/\//g, '-')}.pdf"`, 'Cache-Control': 'private, no-store' });
    res.send(pdf);
});
staff.get('/api-keys', support, async (req, res) => ok(res, await admin.apiKeys()));
staff.post('/api-keys/:id/revoke', adminOnly, idParam(), v.body(z.object({ reason: z.string().trim().min(3).max(200) })), async (req, res) => { await admin.revokeApiKey(req.actor.userId, req.params.id, req.body.reason); ok(res, { revoked: true }); });
staff.get('/queue', support, async (req, res) => ok(res, await admin.queueHealth()));

// ---- providers, models, routing (owners of the platform only) ------------------------------
const httpUrl = z.string().url().max(300).startsWith('https://').or(z.literal(''));
const providerPatch = z.object({
    name: z.string().trim().min(1).max(60).optional(),
    docsUrl: httpUrl.optional(), pricingUrl: httpUrl.optional(), termsUrl: httpUrl.optional(),
    authMethod: z.string().max(120).optional(), rateLimitNote: z.string().max(500).optional(),
    enabled: z.boolean().optional(), priority: z.number().int().min(1).max(1000).optional(),
    maxInflight: z.number().int().min(1).max(500).optional(), timeoutMs: z.number().int().min(1000).max(180_000).optional(),
    allowTesting: z.boolean().optional(), allowApp: z.boolean().optional(), allowApi: z.boolean().optional(),
    permissionNote: z.string().trim().max(1000).optional(), permissionRestrictions: z.string().trim().max(1000).optional(),
}).strict();
const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{1,39}$/, 'Lower-case letters, digits and hyphens.');

// The platform returns the person to the web app, which hands us the code.
router.post('/social/callback', requireAuth, v.body(z.object({ state: z.string().min(20).max(200), code: z.string().min(1).max(2000) }).strict()),
    async (req, res) => ok(res, await social.finish(req.actor, req.body)));

staff.get('/social', adminOnly, async (req, res) => ok(res, await social.adminList()));
staff.get('/social/operations', adminOnly, async (req, res) => ok(res, await social.adminOperations()));
staff.put('/social/:platform/credential', adminOnly, v.body(z.object({ name: z.enum(['client_id', 'client_secret']), value: z.string().trim().min(4).max(500) }).strict()),
    async (req, res) => { await social.adminSetCredential(req.actor.userId, req.params.platform, req.body.name, req.body.value); ok(res, { saved: true }); });
staff.patch('/social/:platform', adminOnly, v.body(z.object({ enabled: z.boolean().optional(), allowTesting: z.boolean().optional(), approvalNote: z.string().trim().max(500).nullable().optional() }).strict()),
    async (req, res) => { await social.adminUpdate(req.actor.userId, req.params.platform, req.body); ok(res, { updated: true }); });

staff.get('/providers', adminOnly, async (req, res) => ok(res, await providerStore.adminList()));
staff.post('/providers', adminOnly, v.body(z.object({ id: slug, name: z.string().trim().min(1).max(60), docsUrl: httpUrl.optional(), pricingUrl: httpUrl.optional(), termsUrl: httpUrl.optional(), authMethod: z.string().max(120).optional() }).strict()),
    async (req, res) => { await providerStore.create(req.body, req.actor.userId); ok(res, { created: true }, 201); });
staff.patch('/providers/:name', adminOnly, v.body(providerPatch), async (req, res) => { await providerStore.update(req.params.name, req.body, req.actor.userId); ok(res, { updated: true }); });
staff.put('/providers/:name/credentials/:credential', adminOnly, v.body(z.object({ value: z.string().trim().min(8).max(500) }).strict()), async (req, res) => {
    await providerStore.setCredential(req.params.name, req.params.credential, req.body.value, req.actor.userId);
    // A free account or price lookup, so a mistyped key shows up now and not on a customer's first job.
    const check = await providerStore.check(req.params.name, req.actor.userId);
    ok(res, { saved: true, check: { ok: check.ok, detail: check.detail } });
});
staff.delete('/providers/:name/credentials/:credential', adminOnly, async (req, res) => {
    await providerStore.revokeCredential(req.params.name, req.params.credential, req.actor.userId);
    ok(res, { revoked: true });
});
staff.post('/providers/:name/test', adminOnly, async (req, res) => ok(res, await providerStore.check(req.params.name, req.actor.userId)));
staff.get('/providers/:name/authorizations', adminOnly, async (req, res) => ok(res, await providerStore.authorizations(req.params.name)));
staff.get('/providers/:name/failures', adminOnly, async (req, res) => ok(res, await providerStore.failures(req.params.name)));

const modelPatch = z.object({
    name: z.string().trim().min(1).max(80).optional(), description: z.string().trim().max(500).optional(),
    family: z.string().regex(/^[a-z0-9][a-z0-9.-]{1,79}$/).optional(), providerModelId: z.string().trim().min(1).max(200).optional(),
    enabled: z.boolean().optional(), creditsOverride: z.number().int().min(1).max(100_000).nullable().optional(),
    tier: z.enum(['fast', 'quality', 'premium', 'tool']).optional(), qualityScore: z.number().int().min(0).max(100).nullable().optional(),
    qualitySource: z.string().trim().max(500).nullable().optional(), sort: z.number().int().min(0).max(10_000).optional(),
    commercialUse: z.enum(['permitted', 'restricted', 'unverified']).optional(), licenceNote: z.string().max(500).nullable().optional(),
    docUrl: httpUrl.nullable().optional(), typicalSeconds: z.number().int().min(1).max(3600).nullable().optional(),
    params: z.array(z.record(z.unknown())).max(30).optional(), inputMap: z.record(z.unknown()).optional(),
    outputMap: z.record(z.unknown()).optional(), constraints: z.record(z.unknown()).optional(),
    pricing: z.record(z.unknown()).nullable().optional(), priceBasis: z.enum(['listed', 'published_example', 'live_api', 'none']).optional(),
}).strict();
const modelCreate = modelPatch.extend({
    id: z.string().regex(/^[a-z0-9][a-z0-9.-]{1,79}$/), providerId: slug, media: z.enum(['image', 'video', 'audio', '3d', 'text']), task: z.string().max(40),
});

staff.get('/models', adminOnly, async (req, res) => ok(res, await admin.models()));
staff.get('/categories', adminOnly, async (req, res) => ok(res, await catalog.categories()));
staff.post('/models', adminOnly, v.body(modelCreate), async (req, res) => { await admin.createModel(req.actor.userId, req.body); ok(res, { created: true }, 201); });
staff.patch('/models/:id', adminOnly, v.body(modelPatch), async (req, res) => { await admin.updateModel(req.actor.userId, req.params.id, req.body); ok(res, { updated: true }); });
staff.get('/models/:id/history', adminOnly, async (req, res) => ok(res, await admin.modelHistory(req.params.id)));
// Costs real money at the provider, so it is rate limited like any generation.
staff.post('/models/:id/test', adminOnly, generateLimiter(), v.body(z.object({ params: z.record(z.unknown()).default({}) })), async (req, res) => {
    const job = await jobs.createTest(req.actor, req.params.id, req.body.params);
    ok(res, await jobs.view(job), 202);
});

staff.get('/routing', adminOnly, async (req, res) => ok(res, await admin.routingRules()));
staff.put('/routing/:family', adminOnly, v.body(z.object({ strategy: z.enum(['priority', 'lowest_cost', 'fastest', 'balanced']), failover: z.boolean() }).strict()), async (req, res) => {
    await admin.setRoutingRule(req.actor.userId, req.params.family, req.body);
    ok(res, { saved: true });
});

staff.get('/usage-report', finance, v.query(z.object({ days: z.coerce.number().int().min(7).max(365).default(30) })), async (req, res) => ok(res, await admin.usageReport(req.valid.days)));

staff.get('/settings', adminOnly, async (req, res) => ok(res, await require('../service/settings').all()));
staff.patch('/settings', adminOnly, v.body(z.object({
    credit_cost_basis_usd_micros: z.number().int().min(100).max(1_000_000).optional(),
    promotional_credit_valid_days: z.number().int().min(1).max(730).optional(),
    generation_enabled: z.boolean().optional(),
    signup_open: z.boolean().optional(),
    developer_api_open: z.boolean().optional(),
    abuse_signup_flag_per_ip_day: z.number().int().min(2).max(1000).optional(),
    abuse_signup_hold_per_ip_day: z.number().int().min(2).max(1000).optional(),
    abuse_ip_trusted: z.boolean().optional(),
    generation_limits: z.object({
        free: z.object({ daily: z.number().int().min(0).max(100_000), monthly: z.number().int().min(0).max(1_000_000) }),
        paid: z.object({ daily: z.number().int().min(0).max(100_000), monthly: z.number().int().min(0).max(1_000_000) }),
    }).optional(),
    usd_inr_rate: z.number().min(1).max(1000).nullable().optional(),
    moderation_blocked_terms: z.array(z.string().trim().min(2).max(60)).max(500).optional(),
    content_classifier: z.enum(['off', 'openai']).optional(),
}).strict()), async (req, res) => {
    if (req.body.content_classifier === 'openai' && !(await providerStore.configured('openai'))) {
        throw require('../utils/errors').badRequest('Add the OpenAI key first (Admin -> Providers). The check uses it.');
    }
    ok(res, await admin.updateSettings(req.actor.userId, req.body));
});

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
    usdPriceMinor: z.number().int().min(100).nullable().optional(),
    active: z.boolean().optional(),
})), async (req, res) => { await admin.updatePack(req.actor.userId, req.params.code, req.body); ok(res, { updated: true }); });

staff.get('/payments/setup', finance, async (req, res) => ok(res, await billingSetup.status()));
// Creates a plan in the Razorpay account, so only on an explicit click.
staff.post('/plans/:code/connect', finance, async (req, res) => ok(res, await billingSetup.connectPlan(req.actor.userId, req.params.code)));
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

staff.get('/moderation/outputs', moderator, v.query(z.object({ kind: z.enum(['image', 'video', 'audio', 'model3d', 'text']).optional() })), async (req, res) => ok(res, await admin.recentOutputs(req.valid, req.actor.userId)));
staff.post('/moderation/outputs/:id/remove', moderator, idParam(), v.body(z.object({ reason: z.string().trim().min(3).max(500) })), async (req, res) => {
    await admin.removeOutput(req.actor.userId, req.params.id, req.body.reason);
    ok(res, { removed: true });
});
staff.get('/audit', adminOnly, v.query(z.object({
    before: z.coerce.number().int().optional(), action: z.string().regex(/^[a-z_.]{1,60}$/).optional(), actorId: uuid.optional(), targetId: z.string().max(80).optional(),
})), async (req, res) => ok(res, await reports.auditSearch(req.valid)));

const period = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) });
staff.get('/reports/wallets', finance, v.query(period), async (req, res) => ok(res, await reports.wallets(req.valid.days)));
staff.get('/reports/customers', finance, v.query(period), async (req, res) => ok(res, await reports.customers(req.valid.days)));
staff.get('/reports/products', finance, v.query(period), async (req, res) => ok(res, await reports.products(req.valid.days)));
staff.get('/teams', support, async (req, res) => ok(res, await reports.teams()));
staff.get('/workflow-runs', support, v.query(z.object({ status: z.enum(['running', 'waiting_approval', 'succeeded', 'failed', 'canceled']).optional() })), async (req, res) => ok(res, await reports.workflowRuns(req.valid)));
staff.post('/workflow-runs/:id/cancel', support, idParam(), v.body(z.object({ reason: z.string().trim().min(3).max(500) })), async (req, res) => { await reports.cancelRun(req.actor.userId, req.params.id, req.body.reason); ok(res, { canceled: true }); });
// Abuse controls: what happened, who to look at, and what staff decided.
staff.get('/abuse/summary', support, v.query(z.object({ days: z.coerce.number().int().min(1).max(90).default(7) })), async (req, res) => ok(res, await abuse.summary(req.valid.days)));
staff.get('/abuse/events', support, v.query(z.object({ kind: z.string().max(40).optional(), userId: z.string().uuid().optional(), severity: z.enum(['info', 'warn', 'block']).optional(), offset: z.coerce.number().int().min(0).default(0) })), async (req, res) => ok(res, await abuse.events(req.valid)));
staff.get('/abuse/flags', support, v.query(z.object({ status: z.enum(['open', 'released', 'dismissed', 'suspended']).default('open') })), async (req, res) => ok(res, await abuse.flags(req.valid.status)));
staff.post('/abuse/flags/:id/resolve', adminOnly, v.body(z.object({ action: z.enum(['release', 'dismiss', 'suspend']), reason: z.string().trim().min(3).max(500) })), async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) throw require('../utils/errors').badRequest('Bad flag id.');
    ok(res, await abuse.resolveFlag(req.actor.userId, id, req.body.action, req.body.reason));
});
staff.get('/users/:id/usage', support, idParam(), async (req, res) => ok(res, await abuse.userUsage(req.params.id)));
staff.get('/users/:id/timeline', support, idParam(), async (req, res) => ok(res, await reports.timeline(req.params.id)));
staff.get('/users/:id/notes', support, idParam(), async (req, res) => ok(res, await reports.notes(req.params.id)));
staff.post('/users/:id/notes', support, idParam(), v.body(z.object({ body: z.string().trim().min(2).max(2000) })), async (req, res) => ok(res, await reports.addNote(req.actor.userId, req.params.id, req.body.body), 201));
staff.get('/moderation/reports', moderator, async (req, res) => ok(res, await reports.contentReports()));
staff.post('/moderation/reports/:id/resolve', moderator, idParam(), v.body(z.object({ action: z.enum(['remove', 'dismiss']), reason: z.string().trim().min(3).max(500) })), async (req, res) => {
    await reports.resolveReport(req.actor.userId, req.params.id, req.body);
    ok(res, { resolved: true });
});

router.use('/workspaces', require('./workspaces'));
router.use('/admin', staff);

module.exports = router;
