'use strict';
// admin-service :: support desk access control.
//
// Two questions, answered here and nowhere else:
//   1. WHAT may this person do on the desk?   -> role -> permissions   (ROLE_PERMISSIONS)
//   2. FOR WHICH brands?                      -> scope: all sites, or an explicit site list
//
// Identity is NOT decided here. The caller is already authenticated by auth-service (RS256,
// @baalvion/auth-node). We only map that verified user id to a row in admin.support_agents.
// Exactly one token role is implicitly full-access: the explicit GLOBAL platform role
// `platform_admin` (auth.users.platform_role, auth-service migration 006). Nothing else is:
//   - `super_admin` is also a legacy org-membership value (auth.team_members allows it, and
//     auth-service's own C4 note says it "may be tenant-scoped"), so on its own it cannot mean
//     "every brand's customers";
//   - org `owner` / `admin` are self-service or per-organization roles;
//   - `platform_support_admin` is a platform role that auth-node deliberately gives no data
//     bypass;
//   - the legacy functional role `support` (auth-node vocabulary) and the ai-service business
//     role `support` are unrelated to this desk.
// Everyone else needs an active row in admin.support_agents with an explicit site scope.
//
// Fail closed everywhere: unknown role -> no permissions; agent with no sites -> empty scope;
// suspended agent -> no access.

const { AppError } = require('../utils/errors');

const PLATFORM_ROLES = ['platform_admin'];

const SUPPORT_ROLES = ['support_readonly', 'support_agent', 'support_lead', 'support_manager'];

// Ordered low -> high. Used to stop anyone granting a role above their own.
const ROLE_RANK = { support_readonly: 1, support_agent: 2, support_lead: 3, support_manager: 4, platform_admin: 5 };

const READONLY = ['ticket.read', 'activity.read', 'macro.read', 'report.read'];
const AGENT = [
    ...READONLY,
    'ticket.reply', 'ticket.note', 'ticket.update', 'ticket.escalate', 'ticket.close', 'ticket.reopen', 'ticket.revoke_access',
];
const LEAD = [
    ...AGENT,
    'ticket.assign', 'macro.manage', 'customer.timeline', 'agent.read',
    // Bulk extraction of ticket data is its own permission, not part of "can read reports".
    'report.export',
];
const MANAGER = [
    ...LEAD,
    'customer.privacy', 'agent.manage', 'site.read',
];
// Only platform admins configure sites (enable a brand, set its support address / SLA).
const PLATFORM = [...MANAGER, 'site.manage', 'agent.manage.all'];

const ROLE_PERMISSIONS = Object.freeze({
    support_readonly: new Set(READONLY),
    support_agent: new Set(AGENT),
    support_lead: new Set(LEAD),
    support_manager: new Set(MANAGER),
    platform_admin: new Set(PLATFORM),
});

/** Every permission string, for docs and tests. */
const ALL_PERMISSIONS = Object.freeze([...new Set(PLATFORM)].sort());

function can(access, permission) {
    if (!access) return false;
    const set = ROLE_PERMISSIONS[access.role];
    return !!set && set.has(permission);
}

/** Throws 403 unless `access` holds `permission`. */
function assertCan(access, permission) {
    if (!can(access, permission)) {
        throw new AppError('FORBIDDEN', 'Your support role does not allow this action', 403);
    }
}

/** True if the caller may touch data belonging to `siteId` (null = legacy un-branded rows). */
function canSeeSite(access, siteId) {
    if (!access) return false;
    if (access.all) return true;
    if (!siteId) return false; // un-branded legacy rows: all-sites staff only
    return access.siteIds.includes(siteId);
}

/**
 * Single-resource guard. Answers 404 (not 403) for a ticket in another brand so a
 * brand-scoped agent cannot even learn that a ticket number exists elsewhere.
 */
function assertSiteVisible(access, siteId, what = 'Ticket') {
    if (!canSeeSite(access, siteId)) throw new AppError('NOT_FOUND', `${what} not found`, 404);
}

/**
 * Append a brand filter to a WHERE list. `col` must be a trusted column reference
 * (never user input). Binds are positional ($n) like the rest of this service.
 *   all-sites  -> no restriction
 *   otherwise  -> col = ANY($n); an empty list matches nothing
 */
function scopeWhere(access, where, bind, col = 't.site_id') {
    if (!access) { where.push('FALSE'); return; }
    if (access.all) return;
    bind.push(access.siteIds);
    where.push(`${col} = ANY($${bind.length}::text[])`);
}

/**
 * May `actor` create/modify a staff record with this role and site scope?
 * Rule: nobody grants a role above their own; only platform admins grant
 * support_manager or all-sites; a manager may only grant sites they hold themselves.
 */
function assertCanGrant(actor, { role, allSites, siteIds }) {
    if (!SUPPORT_ROLES.includes(role)) {
        throw new AppError('VALIDATION_ERROR', `role must be one of: ${SUPPORT_ROLES.join(', ')}`, 400);
    }
    if (can(actor, 'agent.manage.all')) return;               // platform admin
    assertCan(actor, 'agent.manage');
    if (ROLE_RANK[role] >= ROLE_RANK[actor.role]) {
        throw new AppError('FORBIDDEN', 'You cannot grant a role equal to or above your own', 403);
    }
    if (allSites) throw new AppError('FORBIDDEN', 'Only platform admins can grant access to all sites', 403);
    for (const s of siteIds || []) {
        if (!actor.all && !actor.siteIds.includes(s)) {
            throw new AppError('FORBIDDEN', `You do not have access to site "${s}", so you cannot grant it`, 403);
        }
    }
}

/**
 * Pure: build the access object from a verified token's roles and (optional) agent row.
 * `agent` = { role, status, all_sites, site_ids[] } or null.
 */
function buildAccess({ userId, roles }, agent) {
    if ((roles || []).some((r) => PLATFORM_ROLES.includes(r))) {
        return { userId, role: 'platform_admin', all: true, siteIds: [], platform: true };
    }
    if (!agent || agent.status !== 'active' || !ROLE_PERMISSIONS[agent.role]) return null;
    return {
        userId,
        role: agent.role,
        all: agent.all_sites === true,
        siteIds: Array.isArray(agent.site_ids) ? agent.site_ids.filter(Boolean) : [],
        platform: false,
        displayName: agent.display_name || '',
        email: agent.email || '',
    };
}

let _db;
function getDb() { if (!_db) _db = require('../models'); return _db; }

async function loadAgent(userId) {
    const db = getDb();
    const [row] = await db.sequelize.query(
        `SELECT a.user_id, a.email, a.display_name, a.role, a.status, a.all_sites,
                COALESCE((SELECT array_agg(s.site_id ORDER BY s.site_id) FROM admin.support_agent_sites s
                           WHERE s.user_id = a.user_id), '{}') AS site_ids
           FROM admin.support_agents a WHERE a.user_id = $1`,
        { type: db.Sequelize.QueryTypes.SELECT, bind: [userId] },
    );
    return row || null;
}

/**
 * Express middleware factory. Place AFTER authMiddleware. `permission` is required so a
 * route can never be mounted "open to any support staff" by accident.
 */
function requireSupport(permission) {
    if (!permission) throw new Error('requireSupport(permission) — permission is mandatory');
    return async (req, _res, next) => {
        try {
            const auth = req.auth;
            if (!auth || !auth.userId) throw new AppError('UNAUTHORIZED', 'Authentication required', 401);
            const isPlatform = (auth.roles || []).some((r) => PLATFORM_ROLES.includes(r));
            const agent = isPlatform ? null : await loadAgent(auth.userId);
            const access = buildAccess({ userId: auth.userId, roles: auth.roles }, agent);
            if (!access) throw new AppError('FORBIDDEN', 'Support desk access required', 403);
            assertCan(access, permission);
            access.label = (auth.email || auth.name || access.displayName || access.email || 'Support');
            req.support = access;
            next();
        } catch (err) { next(err); }
    };
}

module.exports = {
    PLATFORM_ROLES, SUPPORT_ROLES, ROLE_RANK, ROLE_PERMISSIONS, ALL_PERMISSIONS,
    can, assertCan, canSeeSite, assertSiteVisible, scopeWhere, assertCanGrant,
    buildAccess, loadAgent, requireSupport,
};
