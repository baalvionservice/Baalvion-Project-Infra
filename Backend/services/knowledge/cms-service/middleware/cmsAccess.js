/**
 * CMS-level RBAC middleware.
 *
 * CMS roles (stored in cms.website_members.role):
 *   cms_admin       → 100
 *   cms_editor      → 80
 *   cms_publisher   → 70
 *   cms_reviewer    → 60
 *   cms_seo_manager → 50
 *   cms_author      → 40
 *   cms_contributor → 20
 *   cms_viewer      → 10
 *
 * Platform super_admin/owner/admin bypass all CMS-level checks.
 */

const db = require('../models');
const { AppError } = require('../utils/errors');
const { resolveWebsiteIdParam } = require('./resolveWebsite');

const CMS_ROLE_LEVEL = {
    cms_admin: 100,
    cms_editor: 80,
    cms_publisher: 70,
    cms_compliance: 65,
    cms_reviewer: 60,
    cms_seo_manager: 50,
    cms_author: 40,
    cms_contributor: 20,
    cms_viewer: 10,
};

// Staff only. `owner` and `admin` are roles inside a customer's own organization — every
// sign-up is `owner` of theirs — so they give no authority over the platform.
const PLATFORM_BYPASS_ROLES = ['super_admin', 'platform_admin'];

/**
 * Load the caller's CMS role for a specific website and attach to req.cmsRole.
 * Must be used AFTER authMiddleware. The websiteId must be in req.params.websiteId.
 */
const loadCmsRole = async (req, res, next) => {
    try {
        if (!req.auth) return next(new AppError('UNAUTHORIZED', 'Authentication required', 401));

        // Normalise a slug in :websiteId to the canonical UUID before anything
        // (controllers, membership lookup, and the platform bypass below) reads
        // it. Done here because loadCmsRole is the first handler on every
        // website-scoped route, so the rewrite shares the route's param layer.
        await resolveWebsiteIdParam(req);

        // Platform admins bypass website-level membership checks (canonical roles[]).
        const callerRoles = Array.isArray(req.auth.roles) ? req.auth.roles : (req.auth.role != null ? [req.auth.role] : []);
        if (callerRoles.some((r) => PLATFORM_BYPASS_ROLES.includes(r))) {
            req.cmsRole = 'cms_admin';
            req.cmsLevel = 100;
            return next();
        }

        const websiteId = req.params.websiteId || req.body.websiteId || req.query.websiteId;
        if (!websiteId) return next(new AppError('BAD_REQUEST', 'websiteId is required', 400));

        const member = await db.CmsWebsiteMember.findOne({
            where: { websiteId, userId: req.auth.userId },
        });

        if (!member) {
            return next(new AppError('FORBIDDEN', 'You are not a member of this website', 403));
        }

        // A lapsed grant is no grant. Checked here rather than in each caller because this is
        // the single place every website-scoped route resolves a role — missing it in one
        // route would leave expired access working on that route alone.
        if (member.expiresAt && new Date(member.expiresAt).getTime() <= Date.now()) {
            return next(new AppError('FORBIDDEN', 'Your access to this website has expired', 403));
        }

        req.cmsRole = member.role;
        req.cmsLevel = CMS_ROLE_LEVEL[member.role] || 0;
        return next();
    } catch (err) {
        return next(err);
    }
};

/**
 * Build the caller's website "scope" for org-filtered service queries.
 *
 * Platform principals (super_admin/owner/admin) operate across ALL organizations,
 * so they are NOT org-scoped — their token's org_id must not filter away websites
 * that belong to other orgs (the platform owner hosts many sites under the platform
 * org). Everyone else is strictly org-scoped. Mirrors websiteService.orgFilter and
 * the bypass in loadCmsRole; shared so every controller/middleware scopes the same way.
 */
const callerScope = (req) => {
    const roles = Array.isArray(req.auth?.roles)
        ? req.auth.roles
        : (req.auth?.role != null ? [req.auth.role] : []);
    return {
        orgId: req.user?.orgId ?? req.auth?.orgId,
        isPlatformAdmin: roles.some((r) => PLATFORM_BYPASS_ROLES.includes(r)),
        // Needed to scope the websites LIST to the caller's memberships. Detail routes are
        // already membership-gated by loadCmsRole, but the list was only org-filtered, so a
        // contributor on one site could enumerate every site in the org.
        userId: req.auth?.userId ?? req.user?.id ?? null,
    };
};

/**
 * Require a minimum CMS role level.
 * minRole can be a role name string or a numeric level.
 */
const requireCmsRole = (...minRoles) => (req, res, next) => {
    if (!req.cmsLevel && req.cmsLevel !== 0) {
        return next(new AppError('FORBIDDEN', 'CMS access not verified', 403));
    }
    const minLevel = Math.min(...minRoles.map(r =>
        typeof r === 'number' ? r : (CMS_ROLE_LEVEL[r] || 0)
    ));
    if (req.cmsLevel < minLevel) {
        return next(new AppError('FORBIDDEN', 'Insufficient CMS permissions', 403));
    }
    return next();
};

module.exports = { loadCmsRole, requireCmsRole, callerScope, CMS_ROLE_LEVEL, PLATFORM_BYPASS_ROLES };
