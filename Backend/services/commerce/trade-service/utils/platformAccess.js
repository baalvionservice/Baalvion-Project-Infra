'use strict';
/**
 * The one place that decides who may act beyond their own company.
 *
 * `owner` and `admin` are roles INSIDE a company: every self-service sign-up is the owner of its
 * own, and an owner can invite admins. Neither says anything about the platform, so neither may
 * ever grant access to another company's data on its own.
 *
 * Authority comes from a platform role (stored on the user, never a company membership), or from a
 * company type that only platform staff can create. Self-service sign-up can create `buyer` and
 * `seller` companies only, so those never qualify.
 */
const { AppError } = require('./errors');

const PLATFORM_ROLES = new Set(['super_admin', 'platform_admin', 'platform_security_admin']);
const COMPANY_ADMIN_ROLES = ['owner', 'admin'];
const REVIEWER_ROLES = [...COMPANY_ADMIN_ROLES, 'operator', 'reviewer'];

const rolesOf = (auth) => {
    if (!auth) return [];
    if (Array.isArray(auth.roles) && auth.roles.length) return auth.roles;
    return auth.role ? [auth.role] : [];
};
const hasAny = (auth, wanted) => rolesOf(auth).some((r) => wanted.includes(r));

/** Baalvion's own staff. */
function isPlatformStaff(auth) {
    return rolesOf(auth).some((r) => PLATFORM_ROLES.has(r)) || (!!auth && auth.orgType === 'platform_owner');
}

/** Staff, or the appointed compliance agency whose job is reviewing other companies. */
function isReviewer(auth) {
    return isPlatformStaff(auth) || (!!auth && auth.orgType === 'compliance_agency' && hasAny(auth, REVIEWER_ROLES));
}

/** Who may read and act on records that belong to another company. */
function hasCrossTenantAccess(auth) {
    return isReviewer(auth) || (!!auth && auth.orgType === 'insurance_provider' && hasAny(auth, COMPANY_ADMIN_ROLES));
}

const gate = (check, message) => (req, res, next) => {
    if (!req.auth) return next(new AppError('UNAUTHORIZED', 'Authentication required', 401));
    if (!check(req.auth)) return next(new AppError('FORBIDDEN', message, 403));
    return next();
};

const requirePlatformStaff = gate(isPlatformStaff, 'Platform staff only');
const requireReviewer = gate(isReviewer, 'Compliance reviewers only');

module.exports = {
    isPlatformStaff,
    isReviewer,
    hasCrossTenantAccess,
    requirePlatformStaff,
    requireReviewer,
};
