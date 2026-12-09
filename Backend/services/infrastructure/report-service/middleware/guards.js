'use strict';
const { Errors } = require('../utils/errors');

// Authoring/running reports is privileged. Service principals (internal key) pass.
const REPORT_ROLES = ['super_admin', 'owner', 'admin', 'analyst', 'finance', 'service'];

const requireReportRole = (req, res, next) => {
    if (!req.auth) return next(Errors.unauthorized());
    if (req.internal) return next();
    const roles = req.auth.roles || [];
    const perms = req.auth.permissions || [];
    const ok = roles.some((r) => REPORT_ROLES.includes(r)) || perms.includes('*') || perms.includes('reports:read') || perms.includes('reports:write');
    return ok ? next() : next(Errors.forbidden('Requires a report role or reports:* permission'));
};

// Scope a query to the caller's org unless they are a platform-wide admin.
const orgScope = (req) => {
    const roles = req.auth?.roles || [];
    const perms = req.auth?.permissions || [];
    // `owner` is every sign-up's role in its own organization, not a platform role.
    const isPlatform = req.internal || roles.includes('super_admin') || roles.includes('platform_admin') || perms.includes('*');
    if (isPlatform) return null;
    // null means "every organization", so a caller without one gets nothing instead.
    if (!req.auth?.orgId) throw Errors.forbidden('Account has no organization');
    return req.auth.orgId;
};

module.exports = { requireReportRole, orgScope };
