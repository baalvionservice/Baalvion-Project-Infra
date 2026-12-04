'use strict';
const { createAuthMiddleware } = require('@baalvion/auth-node');
const config = require('../config/appConfig');
const workspaces = require('../service/workspaces');
const { forbidden, notFound } = require('../utils/errors');

const requireAuth = createAuthMiddleware({
    jwksUri: config.jwt.jwksUri,
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
    staticPublicKey: config.jwt.publicKey,
});

const isOperator = (req) => req.auth.roles.some((r) => config.operatorRoles.includes(r));

const requireOperator = (req, res, next) => (
    isOperator(req) ? next() : next(forbidden('Only platform staff can do that.'))
);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Admits a caller to the workspace in the URL according to this service's own membership
 * table. Roles and organisation ids in the token grant nothing here.
 */
const inRole = (...roles) => async (req, res, next) => {
    try {
        const { workspaceId } = req.params;
        if (!UUID.test(workspaceId)) throw notFound('Workspace');
        const workspace = await workspaces.membership(workspaceId.toLowerCase(), String(req.auth.userId));
        if (!workspace) throw notFound('Workspace');
        if (roles.length && !roles.includes(workspace.role)) throw forbidden();
        req.workspace = workspace;
        return next();
    } catch (err) {
        return next(err);
    }
};

/**
 * Platform staff can repair a workspace's team. That alone does not open its leads: they
 * would have to add themselves as a member, which the audit trail records.
 */
const ownerOrOperator = (req, res, next) => {
    if (!isOperator(req)) return inRole('owner')(req, res, next);
    if (!UUID.test(req.params.workspaceId)) return next(notFound('Workspace'));
    req.workspace = { id: req.params.workspaceId.toLowerCase() };
    return next();
};

module.exports = { requireAuth, requireOperator, isOperator, inRole, ownerOrOperator, UUID };
