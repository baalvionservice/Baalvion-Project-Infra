'use strict';
const { Errors } = require('../utils/errors');

// Managing tenants/branding/domains/entitlements is privileged. Service principals pass.
const TENANT_ROLES = ['super_admin', 'owner', 'admin', 'country_admin', 'organization_admin', 'service'];

const requireTenantAdmin = (req, res, next) => {
    if (!req.auth) return next(Errors.unauthorized());
    if (req.internal) return next();
    const roles = req.auth.roles || [];
    const perms = req.auth.permissions || [];
    const ok = roles.some((r) => TENANT_ROLES.includes(r)) || perms.includes('*') || perms.includes('tenant:write') || perms.includes('tenant:read');
    return ok ? next() : next(Errors.forbidden('Requires a tenant-admin role or tenant:* permission'));
};

// Platform-wide admins see all tenants; org admins are scoped to their own org's tenants.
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

module.exports = { requireTenantAdmin, orgScope };
