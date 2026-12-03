'use strict';
// /v1/workspaces. Mounted under the session API; every handler resolves membership first.
const express = require('express');
const { z } = require('zod');
const { requireAuth, requireVerifiedEmail } = require('../middleware/auth');
const { couponLimiter } = require('../middleware/rateLimit');
const v = require('../middleware/validate');
const { ok } = require('../utils/respond');
const workspaces = require('../service/workspaces');

const router = express.Router();
const uuid = z.string().uuid();
const credits = z.number().int().min(0).max(10_000_000);
const memberRole = z.enum(['admin', 'editor', 'viewer']);

for (const name of ['memberId', 'inviteId']) {
    router.param(name, (req, res, next, value) => (uuid.safeParse(value).success ? next() : res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Not found.' } })));
}

router.use(requireAuth);

router.get('/', async (req, res) => ok(res, await workspaces.list(req.actor.userId)));
router.post('/', requireVerifiedEmail, v.body(z.object({ name: z.string().trim().min(1).max(80), timezone: z.string().max(60).optional() })),
    async (req, res) => ok(res, await workspaces.create(req.actor.userId, req.body), 201));
router.get('/profile', async (req, res) => ok(res, await workspaces.displayName(req.actor.userId)));
router.put('/profile', v.body(z.object({ displayName: z.string().trim().max(60) })), async (req, res) => ok(res, await workspaces.setDisplayName(req.actor.userId, req.body.displayName)));
// Limited like promo codes: both are secrets someone could try to guess.
router.post('/invites/accept', requireVerifiedEmail, couponLimiter(), v.body(z.object({ token: z.string().min(20).max(100) })),
    async (req, res) => ok(res, await workspaces.accept(req.actor.userId, req.body.token)));

router.get('/:ws', async (req, res) => ok(res, workspaces.present(await workspaces.access(req.actor.userId, req.params.ws))));
router.patch('/:ws', v.body(z.object({ name: z.string().trim().min(1).max(80).optional(), timezone: z.string().max(60).optional(), monthlyCreditCap: credits.nullable().optional() })),
    async (req, res) => ok(res, await workspaces.update(req.actor.userId, req.params.ws, req.body)));
router.delete('/:ws', async (req, res) => { await workspaces.destroy(req.actor.userId, req.params.ws); ok(res, { deleted: true }); });
router.get('/:ws/dashboard', async (req, res) => ok(res, await workspaces.dashboard(req.actor.userId, req.params.ws)));
router.get('/:ws/activity', async (req, res) => ok(res, await workspaces.activity(req.actor.userId, req.params.ws)));
router.get('/:ws/members', async (req, res) => ok(res, await workspaces.members(req.actor.userId, req.params.ws)));
router.patch('/:ws/members/:memberId', v.body(z.object({ role: memberRole.optional(), monthlyCreditLimit: credits.nullable().optional() })), async (req, res) => {
    await workspaces.updateMember(req.actor.userId, req.params.ws, req.params.memberId, req.body);
    ok(res, { updated: true });
});
router.delete('/:ws/members/:memberId', async (req, res) => { await workspaces.removeMember(req.actor.userId, req.params.ws, req.params.memberId); ok(res, { removed: true }); });
router.post('/:ws/transfer', v.body(z.object({ userId: uuid })), async (req, res) => { await workspaces.transfer(req.actor.userId, req.params.ws, req.body.userId); ok(res, { transferred: true }); });
router.get('/:ws/invites', async (req, res) => ok(res, await workspaces.invites(req.actor.userId, req.params.ws)));
router.post('/:ws/invites', requireVerifiedEmail, v.body(z.object({ role: memberRole, label: z.string().trim().max(120).optional(), monthlyCreditLimit: credits.optional() })),
    async (req, res) => ok(res, await workspaces.invite(req.actor.userId, req.params.ws, req.body), 201));
router.delete('/:ws/invites/:inviteId', async (req, res) => { await workspaces.revokeInvite(req.actor.userId, req.params.ws, req.params.inviteId); ok(res, { revoked: true }); });

router.use('/:ws', require('./studio'));

module.exports = router;
