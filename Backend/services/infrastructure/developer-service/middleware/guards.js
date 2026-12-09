'use strict';
const { Errors } = require('../utils/errors');

// Managing your own API keys / webhooks / alerts needs one of these. Every self-service
// sign-up is `owner` of its own workspace, so these say nothing about platform access.
const DEV_ROLES = ['super_admin', 'platform_admin', 'owner', 'admin', 'developer', 'service'];

// Staff roles that may act across organizations. Neither can be self-assigned or invited.
const PLATFORM_ROLES = ['super_admin', 'platform_admin'];

const isPlatform = (req) =>
    Boolean(req.internal)
    || (req.auth?.roles || []).some((r) => PLATFORM_ROLES.includes(r))
    || (req.auth?.permissions || []).includes('*');

const requireDeveloper = (req, res, next) => {
    if (!req.auth) return next(Errors.unauthorized());
    if (req.internal) return next();
    const roles = req.auth.roles || [];
    const perms = req.auth.permissions || [];
    const ok = roles.some((r) => DEV_ROLES.includes(r)) || perms.includes('*') || perms.includes('developer:read') || perms.includes('developer:write');
    return ok ? next() : next(Errors.forbidden('Requires a developer role or developer:* permission'));
};

const requirePlatform = (req, res, next) =>
    (isPlatform(req) ? next() : next(Errors.forbidden('Platform administrators only')));

// The organization a query must be limited to. null means "all of them", so it is
// only ever returned for platform callers.
const orgScope = (req) => {
    if (isPlatform(req)) return null;
    if (!req.auth?.orgId) throw Errors.forbidden('Account has no organization');
    return String(req.auth.orgId);
};

module.exports = { requireDeveloper, requirePlatform, orgScope, isPlatform };
