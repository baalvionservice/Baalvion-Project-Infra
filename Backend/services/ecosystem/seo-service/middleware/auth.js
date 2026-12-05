'use strict';
const { createAuthMiddleware } = require('@baalvion/auth-node');
const config = require('../config/appConfig');
const team = require('../service/team');
const workspaces = require('../service/workspaces');
const { forbidden } = require('../utils/errors');

const requireAuth = createAuthMiddleware({
    jwksUri: config.jwt.jwksUri,
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
    staticPublicKey: config.jwt.publicKey,
});

/** The email claim of a token that requireAuth has already verified. */
function emailOf(req) {
    if (req.auth.emailVerified === false) return null;
    const payload = (req.headers.authorization || '').split('.')[1];
    if (!payload) return null;
    try {
        const { email } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        return typeof email === 'string' ? email.toLowerCase() : null;
    } catch {
        return null;
    }
}

const isOperator = (req) => req.auth.roles.some((r) => config.operatorRoles.includes(r));

/**
 * Access comes from this service's member lists. The caller names a workspace with X-Workspace-Id;
 * one they do not belong to is treated as no access, the same as one that does not exist.
 */
const identify = async (req, res, next) => {
    try {
        const userId = String(req.auth.userId);
        const email = emailOf(req);
        const operator = isOperator(req);
        if (operator) await team.rememberOperator(userId, email);
        let mine = await workspaces.forUser(userId);
        // Without a confirmed email there is no member row, but platform staff still get in.
        if (operator && !mine.some((w) => w.internal)) mine = [{ ...(await workspaces.company()), role: 'admin' }, ...mine];
        // Beta: only admins of the company workspace, whatever else exists.
        if (config.adminOnly) mine = mine.filter((w) => w.internal && w.role === 'admin');
        const asked = req.get?.('x-workspace-id');
        const current = asked ? mine.find((w) => w.id === asked) : mine[0];
        req.me = {
            userId,
            email,
            role: current?.role ?? null,
            workspace: current ? { id: current.id, name: current.name, internal: current.internal, planUntil: current.planUntil ?? null } : null,
            workspaces: mine,
            canCreateWorkspace: config.signup.open && !config.adminOnly && mine.length === 0,
        };
        return next();
    } catch (err) {
        return next(err);
    }
};

const allow = (...roles) => (req, res, next) => (
    roles.includes(req.me.role) ? next() : next(forbidden(req.me.role ? undefined : 'You do not have access to this workspace. Ask its admin for an invitation.'))
);

module.exports = { requireAuth, identify, allow, emailOf };
