'use strict';
// admin-service :: support desk — who works the desk.
//
// An agent is an ordinary auth-service account (login, MFA and sessions are all auth-service)
// plus one row here granting a support role and a brand scope. Nothing in the token changes,
// so adding or removing support access never touches the shared issuer.
//
// Grant rules (enforced by supportAccess.assertCanGrant + the checks below):
//   * nobody grants a role at or above their own,
//   * only platform admins grant support_manager or all-sites access,
//   * a manager can grant only brands they hold themselves,
//   * a manager can only change people strictly below them whose brands they cover,
//   * nobody changes their own grant.

const { AppError } = require('../utils/errors');
const svc = require('./supportService');
const access = require('./supportAccess');
const sitesSvc = require('./supportSites');

const { looksLikeEmail } = require('../utils/emailShape');

function serialize(a) {
    return {
        userId: String(a.user_id), email: a.email, displayName: a.display_name || '', role: a.role,
        allSites: !!a.all_sites, siteIds: a.site_ids || [], status: a.status,
        createdAt: a.created_at, updatedAt: a.updated_at,
    };
}

const SELECT = `SELECT a.*, COALESCE((SELECT array_agg(s.site_id ORDER BY s.site_id) FROM admin.support_agent_sites s WHERE s.user_id = a.user_id), '{}') AS site_ids
                  FROM admin.support_agents a`;

async function listAgents(acc) {
    await svc.ensureSchema();
    access.assertCan(acc, 'agent.read');
    return svc.tx(async (q) => {
        const where = []; const bind = [];
        if (!acc.all) {
            bind.push(acc.siteIds);
            where.push(`EXISTS (SELECT 1 FROM admin.support_agent_sites s WHERE s.user_id = a.user_id AND s.site_id = ANY($1::text[]))`);
        }
        const rows = await q(`${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY a.created_at`, bind);
        return rows.map(serialize);
    });
}

/** The actor may only touch a person strictly below them whose sites they fully cover. */
function assertCanManageTarget(acc, target) {
    if (acc.platform) return;
    if (access.ROLE_RANK[target.role] >= access.ROLE_RANK[acc.role]) throw new AppError('FORBIDDEN', 'You cannot change someone at or above your own role', 403);
    if (target.all_sites) throw new AppError('FORBIDDEN', 'Only platform admins can change an all-sites agent', 403);
    for (const s of target.site_ids || []) {
        if (!acc.all && !acc.siteIds.includes(s)) throw new AppError('FORBIDDEN', 'This person works on a site you do not manage', 403);
    }
}

function validateSites(siteIds) {
    if (!Array.isArray(siteIds)) throw new AppError('VALIDATION_ERROR', 'siteIds must be an array of site ids', 400);
    const out = [...new Set(siteIds.map((s) => String(s).trim()).filter(Boolean))];
    for (const s of out) if (!sitesSvc.siteMeta(s)) throw new AppError('VALIDATION_ERROR', `"${s}" is not a registered site`, 400);
    return out;
}

async function upsertAgent(acc, input, ipAddress) {
    await svc.ensureSchema();
    access.assertCan(acc, 'agent.manage');
    const role = String(input.role || '');
    const allSites = input.allSites === true;
    const siteIds = allSites ? [] : validateSites(input.siteIds || []);
    if (!allSites && siteIds.length === 0) throw new AppError('VALIDATION_ERROR', 'Choose at least one site, or all sites', 400);
    access.assertCanGrant(acc, { role, allSites, siteIds });

    const out = await svc.tx(async (q) => {
        let user;
        if (input.userId) {
            if (!svc.isUserId(input.userId)) throw new AppError('VALIDATION_ERROR', 'userId is not valid', 400);
            [user] = await q('SELECT id, email, full_name FROM auth.users WHERE id::text = $1', [String(input.userId)]);
        } else {
            const email = String(input.email || '').trim().toLowerCase();
            if (!looksLikeEmail(email)) throw new AppError('VALIDATION_ERROR', 'A valid email or userId is required', 400);
            [user] = await q('SELECT id, email, full_name FROM auth.users WHERE lower(email) = $1', [email]);
        }
        if (!user) throw new AppError('NOT_FOUND', 'No account exists for that person. Invite them first (see docs/support/FIRST_SUPPORT_EMPLOYEE.md), then grant support access.', 404);
        if (String(user.id) === String(acc.userId)) throw new AppError('FORBIDDEN', 'You cannot change your own support access', 403);

        const [existing] = await q(`${SELECT} WHERE a.user_id = $1`, [user.id]);
        if (existing) assertCanManageTarget(acc, existing);

        const displayName = String(input.displayName || user.full_name || '').trim().slice(0, 200);
        await q(
            `INSERT INTO admin.support_agents (user_id, email, display_name, role, all_sites, status, created_by)
             VALUES ($1,$2,$3,$4,$5,'active',$6)
             ON CONFLICT (user_id) DO UPDATE SET email = EXCLUDED.email, display_name = EXCLUDED.display_name,
                role = EXCLUDED.role, all_sites = EXCLUDED.all_sites, updated_at = NOW()`,
            [user.id, user.email, displayName, role, allSites, acc.userId]);
        await q('DELETE FROM admin.support_agent_sites WHERE user_id = $1', [user.id]);
        for (const s of siteIds) await q('INSERT INTO admin.support_agent_sites (user_id, site_id) VALUES ($1,$2)', [user.id, s]);
        await svc.record(q, { ...actor(acc), action: existing ? 'agent.updated' : 'agent.granted', details: { subjectUserId: String(user.id), role, allSites, siteIds, previousRole: existing ? existing.role : null } });
        const [row] = await q(`${SELECT} WHERE a.user_id = $1`, [user.id]);
        return row;
    });
    svc.writeAudit('support.agent_granted', { userId: acc.userId, resourceId: out.user_id, metadata: { role, allSites, siteIds }, ipAddress });
    return serialize(out);
}

function actor(acc) { return { actorType: 'staff', actorId: acc.userId, actorLabel: acc.label || acc.role }; }

async function setAgentStatus(acc, userId, status, ipAddress) {
    await svc.ensureSchema();
    access.assertCan(acc, 'agent.manage');
    if (!['active', 'suspended'].includes(status)) throw new AppError('VALIDATION_ERROR', 'status must be active or suspended', 400);
    if (!svc.isUserId(userId)) throw new AppError('NOT_FOUND', 'Agent not found', 404);
    if (String(userId) === String(acc.userId)) throw new AppError('FORBIDDEN', 'You cannot change your own support access', 403);
    const out = await svc.tx(async (q) => {
        const [t] = await q(`${SELECT} WHERE a.user_id = $1`, [userId]);
        if (!t) throw new AppError('NOT_FOUND', 'Agent not found', 404);
        assertCanManageTarget(acc, t);
        await q('UPDATE admin.support_agents SET status = $2, updated_at = NOW() WHERE user_id = $1', [userId, status]);
        // A suspended agent must not keep tickets nobody is working.
        let released = 0;
        if (status === 'suspended') {
            const r = await q(`UPDATE admin.support_tickets SET assignee_id = NULL, assignee_name = NULL, updated_at = NOW()
                                WHERE assignee_id = $1 AND status NOT IN ('resolved','closed') RETURNING id`, [userId]);
            released = r.length;
        }
        await svc.record(q, { ...actor(acc), action: status === 'suspended' ? 'agent.suspended' : 'agent.reactivated', details: { subjectUserId: String(userId), ticketsReleased: released } });
        const [row] = await q(`${SELECT} WHERE a.user_id = $1`, [userId]);
        return row;
    });
    svc.writeAudit(`support.agent_${status}`, { userId: acc.userId, resourceId: userId, metadata: {}, ipAddress });
    return serialize(out);
}

module.exports = { listAgents, upsertAgent, setAgentStatus, assertCanManageTarget };
