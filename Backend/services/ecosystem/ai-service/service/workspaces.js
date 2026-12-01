'use strict';
// Workspaces: who may do what, and whose credits pay. Every route that touches workspace content
// starts with access(), so one query decides isolation for all of them.
const crypto = require('node:crypto');
const db = require('../db/pool');
const audit = require('./audit');
const { sha256 } = require('../utils/secrets');
const { badRequest, notFound, forbidden, conflict, AppError } = require('../utils/errors');

const ROLES = ['viewer', 'editor', 'admin', 'owner'];
// The lowest role that may take each kind of action.
const NEEDS = { read: 'viewer', write: 'editor', manage: 'admin', own: 'owner' };
const INVITE_DAYS = 7;
const MAX_TEAMS_OWNED = 5;
const MAX_MEMBERS = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const atLeast = (role, needed) => ROLES.indexOf(role) >= ROLES.indexOf(needed);

async function personal(userId) {
    const find = () => db.query("SELECT * FROM organizations WHERE owner_id = $1 AND kind = 'personal' AND deleted_at IS NULL", [userId]);
    let { rows: [w] } = await find();
    if (w) return w;
    await db.tx(async (c) => {
        const { rows: [made] } = await c.query(
            "INSERT INTO organizations (name, owner_id, kind) VALUES ('Personal', $1, 'personal') ON CONFLICT DO NOTHING RETURNING id",
            [userId],
        );
        if (made) await c.query("INSERT INTO organization_members (organization_id, user_id, role, monthly_credit_limit) VALUES ($1, $2, 'owner', NULL)", [made.id, userId]);
    });
    ({ rows: [w] } = await find());
    return w;
}

// -> the workspace with the caller's role. A workspace you are not in does not exist for you.
async function access(userId, ref, action = 'read') {
    const id = ref === 'personal' ? (await personal(userId)).id : ref;
    if (!UUID.test(String(id))) throw notFound('Workspace not found.');
    const { rows: [w] } = await db.query(
        `SELECT o.*, m.role, m.monthly_credit_limit FROM organizations o JOIN organization_members m ON m.organization_id = o.id
         WHERE o.id = $1 AND m.user_id = $2 AND o.deleted_at IS NULL`,
        [id, userId],
    );
    if (!w) throw notFound('Workspace not found.');
    if (!atLeast(w.role, NEEDS[action])) throw forbidden(`Your role in this workspace (${w.role}) does not allow that.`);
    return w;
}

const present = (w) => ({
    id: w.id, name: w.name, kind: w.kind, role: w.role, timezone: w.timezone, monthlyCreditCap: w.monthly_credit_cap,
    myMonthlyCreditLimit: w.role === 'owner' ? null : w.monthly_credit_limit, createdAt: w.created_at,
});

async function list(userId) {
    await personal(userId);
    const { rows } = await db.query(
        `SELECT o.*, m.role, m.monthly_credit_limit FROM organizations o JOIN organization_members m ON m.organization_id = o.id
         WHERE m.user_id = $1 AND o.deleted_at IS NULL ORDER BY (o.kind = 'personal') DESC, o.created_at`,
        [userId],
    );
    return rows.map(present);
}

const log = (q, w, actorId, action, details = {}) => q.query(
    'INSERT INTO audit_logs (actor_user_id, action, target_type, target_id, details, workspace_id) VALUES ($1, $2, $3, $4, $5, $6)',
    [actorId, action, 'workspace', w, JSON.stringify(details), w],
);

const validTimezone = (tz) => {
    try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; }
};

async function create(userId, { name, timezone }) {
    if (timezone && !validTimezone(timezone)) throw badRequest('Unknown time zone.', { timezone: ['Use a name like Asia/Kolkata.'] });
    const id = await db.tx(async (c) => {
        await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`teams:${userId}`]);
        const { rows: [{ n }] } = await c.query("SELECT COUNT(*)::int AS n FROM organizations WHERE owner_id = $1 AND kind = 'team' AND deleted_at IS NULL", [userId]);
        if (n >= MAX_TEAMS_OWNED) throw conflict(`You can own up to ${MAX_TEAMS_OWNED} teams.`);
        const { rows: [w] } = await c.query("INSERT INTO organizations (name, owner_id, kind, timezone) VALUES ($1, $2, 'team', $3) RETURNING id", [name, userId, timezone || 'Asia/Kolkata']);
        await c.query("INSERT INTO organization_members (organization_id, user_id, role, monthly_credit_limit) VALUES ($1, $2, 'owner', NULL)", [w.id, userId]);
        await log(c, w.id, userId, 'workspace.create', { name });
        return w.id;
    });
    return present(await access(userId, id));
}

async function update(userId, ref, patch) {
    const w = await access(userId, ref, 'manage');
    if (patch.timezone && !validTimezone(patch.timezone)) throw badRequest('Unknown time zone.', { timezone: ['Use a name like Asia/Kolkata.'] });
    // The cap limits spending of the owner's money, so only the owner moves it.
    if (patch.monthlyCreditCap !== undefined && w.role !== 'owner') throw forbidden('Only the owner can change the team spending cap.');
    const cap = patch.monthlyCreditCap !== undefined ? patch.monthlyCreditCap : w.monthly_credit_cap;
    await db.query('UPDATE organizations SET name = COALESCE($2, name), timezone = COALESCE($3, timezone), monthly_credit_cap = $4, updated_at = now() WHERE id = $1',
        [w.id, w.kind === 'personal' ? null : patch.name ?? null, patch.timezone ?? null, cap]);
    await log(db, w.id, userId, 'workspace.update', patch);
    return present(await access(userId, w.id));
}

async function team(userId, ref, action) {
    const w = await access(userId, ref, action);
    if (w.kind !== 'team') throw badRequest('Your personal workspace has no members. Create a team to work with others.');
    return w;
}

const monthStart = "date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'";
// Finished jobs count what they cost; running ones what they have reserved.
const SPENT = "COALESCE(SUM(CASE WHEN status IN ('queued','submitted','running') THEN estimated_credits ELSE COALESCE(charged_credits, 0) END), 0)::int";

async function members(userId, ref) {
    const w = await access(userId, ref, 'read');
    const { rows } = await db.query(
        `SELECT m.user_id, m.role, m.monthly_credit_limit, m.created_at, u.display_name,
                (SELECT ${SPENT} FROM generation_jobs j WHERE j.workspace_id = m.organization_id AND j.user_id = m.user_id AND j.created_at >= ${monthStart}) AS spent
         FROM organization_members m JOIN users u ON u.id = m.user_id WHERE m.organization_id = $1 ORDER BY m.created_at`,
        [w.id],
    );
    const sees = atLeast(w.role, 'admin');
    return rows.map((r) => ({
        userId: r.user_id,
        name: r.display_name || `Member ${r.user_id.slice(0, 4)}`,
        you: r.user_id === userId,
        role: r.role,
        joinedAt: r.created_at,
        // Spending is visible to those who manage the team, and to each person for themselves.
        monthlyCreditLimit: sees || r.user_id === userId ? r.monthly_credit_limit : undefined,
        spentThisMonth: sees || r.user_id === userId ? r.spent : undefined,
    }));
}

// ---- invitations. No email is sent: the creator passes the link on themselves. ------------

async function invite(userId, ref, { role, label, monthlyCreditLimit = 0 }) {
    const w = await team(userId, ref, 'manage');
    if (w.role !== 'owner' && (role === 'admin' || monthlyCreditLimit > 0)) throw forbidden('Only the owner can invite an admin or let someone spend credits.');
    const { rows: [{ n }] } = await db.query(
        `SELECT (SELECT COUNT(*) FROM organization_members WHERE organization_id = $1)
              + (SELECT COUNT(*) FROM workspace_invites WHERE organization_id = $1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now()) AS n`,
        [w.id],
    );
    if (Number(n) >= MAX_MEMBERS) throw conflict(`A team can have up to ${MAX_MEMBERS} members and open invitations.`);
    const token = crypto.randomBytes(32).toString('base64url');
    const { rows: [i] } = await db.query(
        `INSERT INTO workspace_invites (organization_id, role, label, token_hash, monthly_credit_limit, created_by, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, now() + make_interval(days => $7)) RETURNING id, expires_at`,
        [w.id, role, label || null, sha256(token), monthlyCreditLimit, userId, INVITE_DAYS],
    );
    await log(db, w.id, userId, 'workspace.invite', { role, label: label || null, monthlyCreditLimit });
    // The only time the token exists outside the link.
    return { id: i.id, token, expiresAt: i.expires_at };
}

async function invites(userId, ref) {
    const w = await team(userId, ref, 'manage');
    const { rows } = await db.query(
        `SELECT id, role, label, monthly_credit_limit, created_at, expires_at FROM workspace_invites
         WHERE organization_id = $1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now() ORDER BY created_at DESC`,
        [w.id],
    );
    return rows.map((r) => ({ id: r.id, role: r.role, label: r.label, monthlyCreditLimit: r.monthly_credit_limit, createdAt: r.created_at, expiresAt: r.expires_at }));
}

async function revokeInvite(userId, ref, inviteId) {
    const w = await team(userId, ref, 'manage');
    const { rowCount } = await db.query('UPDATE workspace_invites SET revoked_at = now() WHERE id = $1 AND organization_id = $2 AND accepted_at IS NULL AND revoked_at IS NULL', [inviteId, w.id]);
    if (!rowCount) throw notFound('Invitation not found.');
    await log(db, w.id, userId, 'workspace.invite_revoke', { inviteId });
}

async function accept(userId, token) {
    const id = await db.tx(async (c) => {
        const { rows: [i] } = await c.query(
            `SELECT i.* FROM workspace_invites i JOIN organizations o ON o.id = i.organization_id
             WHERE i.token_hash = $1 AND i.revoked_at IS NULL AND i.accepted_at IS NULL AND i.expires_at > now() AND o.deleted_at IS NULL FOR UPDATE OF i`,
            [sha256(token)],
        );
        if (!i) throw new AppError('INVITE_INVALID', 'This invitation has expired, was withdrawn or has already been used.', 400);
        const { rowCount } = await c.query(
            'INSERT INTO organization_members (organization_id, user_id, role, monthly_credit_limit) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
            [i.organization_id, userId, i.role, i.monthly_credit_limit],
        );
        if (!rowCount) throw conflict('You are already in this team.');
        await c.query('UPDATE workspace_invites SET accepted_by = $2, accepted_at = now() WHERE id = $1', [i.id, userId]);
        await log(c, i.organization_id, userId, 'workspace.join', { role: i.role });
        return i.organization_id;
    });
    return present(await access(userId, id));
}

// ---- members -------------------------------------------------------------------------------

async function target(workspaceId, userId) {
    const { rows: [m] } = await db.query('SELECT role FROM organization_members WHERE organization_id = $1 AND user_id = $2', [workspaceId, userId]);
    if (!m) throw notFound('That person is not in this team.');
    return m;
}

async function updateMember(userId, ref, memberId, { role, monthlyCreditLimit }) {
    const w = await team(userId, ref, 'manage');
    const m = await target(w.id, memberId);
    if (m.role === 'owner') throw forbidden('The owner\'s role and spending cannot be changed.');
    if (w.role !== 'owner') {
        if (monthlyCreditLimit !== undefined) throw forbidden('Only the owner can change how much someone may spend.');
        if (m.role === 'admin' || role === 'admin') throw forbidden('Only the owner can add or change an admin.');
    }
    const limit = monthlyCreditLimit !== undefined ? monthlyCreditLimit : null;
    await db.query(
        `UPDATE organization_members SET role = COALESCE($3, role), monthly_credit_limit = CASE WHEN $4 THEN $5 ELSE monthly_credit_limit END
         WHERE organization_id = $1 AND user_id = $2`,
        [w.id, memberId, role ?? null, monthlyCreditLimit !== undefined, limit],
    );
    await log(db, w.id, userId, 'workspace.member_update', { memberId, role, monthlyCreditLimit });
}

async function removeMember(userId, ref, memberId) {
    const leaving = memberId === userId;
    const w = await team(userId, ref, leaving ? 'read' : 'manage');
    const m = await target(w.id, memberId);
    if (m.role === 'owner') throw conflict('The owner cannot leave. Transfer ownership or delete the team.');
    if (!leaving && m.role === 'admin' && w.role !== 'owner') throw forbidden('Only the owner can remove an admin.');
    await db.query('DELETE FROM organization_members WHERE organization_id = $1 AND user_id = $2', [w.id, memberId]);
    await log(db, w.id, userId, leaving ? 'workspace.leave' : 'workspace.member_remove', { memberId });
}

async function transfer(userId, ref, memberId) {
    const w = await team(userId, ref, 'own');
    if (memberId === userId) throw badRequest('You already own this team.');
    await target(w.id, memberId);
    await db.tx(async (c) => {
        await c.query("UPDATE organization_members SET role = 'admin', monthly_credit_limit = 0 WHERE organization_id = $1 AND user_id = $2", [w.id, userId]);
        await c.query("UPDATE organization_members SET role = 'owner', monthly_credit_limit = NULL WHERE organization_id = $1 AND user_id = $2", [w.id, memberId]);
        // From here the new owner's balance pays, under a cap they have not agreed to yet.
        await c.query('UPDATE organizations SET owner_id = $2, monthly_credit_cap = 0, updated_at = now() WHERE id = $1', [w.id, memberId]);
        await c.query('UPDATE organization_members SET monthly_credit_limit = 0 WHERE organization_id = $1 AND role <> $2', [w.id, 'owner']);
        await log(c, w.id, userId, 'workspace.transfer', { to: memberId });
    });
}

// ---- spending ------------------------------------------------------------------------------

// Called inside the job's transaction, after the payer's wallet is locked, so two requests
// cannot both fit under the same limit.
async function assertWithinLimits(client, w, userId, credits) {
    const spent = async (extra, args) => (await client.query(`SELECT ${SPENT} AS n FROM generation_jobs WHERE workspace_id = $1 AND created_at >= ${monthStart} ${extra}`, args)).rows[0].n;
    if (w.role !== 'owner' && w.monthly_credit_limit !== null) {
        const used = await spent('AND user_id = $2', [w.id, userId]);
        if (used + credits > w.monthly_credit_limit) {
            throw new AppError('TEAM_LIMIT', `This would pass your monthly limit of ${w.monthly_credit_limit} credits in this team (${used} used).`, 402, { limit: w.monthly_credit_limit, used });
        }
    }
    if (w.monthly_credit_cap !== null) {
        const used = await spent('', [w.id]);
        if (used + credits > w.monthly_credit_cap) throw new AppError('TEAM_CAP', 'The team has reached its monthly spending cap.', 402);
    }
}

async function dashboard(userId, ref) {
    const w = await access(userId, ref, 'read');
    const manager = atLeast(w.role, 'admin');
    const scope = manager ? '' : 'AND user_id = $2';
    const args = manager ? [w.id] : [w.id, userId];
    const [{ rows: [month] }, { rows: daily }, { rows: [content] }] = await Promise.all([
        db.query(`SELECT ${SPENT} AS credits, COUNT(*)::int AS jobs, COUNT(*) FILTER (WHERE status = 'failed')::int AS failed FROM generation_jobs WHERE workspace_id = $1 ${scope} AND created_at >= ${monthStart}`, args),
        db.query(
            `SELECT date_trunc('day', created_at) AS day, ${SPENT} AS credits FROM generation_jobs
             WHERE workspace_id = $1 ${scope} AND created_at > now() - interval '30 days' GROUP BY 1 ORDER BY 1`,
            args,
        ),
        db.query(
            `SELECT (SELECT COUNT(*) FROM organization_members WHERE organization_id = $1)::int AS members,
                    (SELECT COUNT(*) FROM uploads WHERE workspace_id = $1 AND deleted_at IS NULL)::int AS files,
                    (SELECT COUNT(*) FROM projects WHERE workspace_id = $1 AND deleted_at IS NULL)::int AS projects,
                    (SELECT COUNT(*) FROM posts WHERE organization_id = $1 AND deleted_at IS NULL)::int AS posts`,
            [w.id],
        ),
    ]);
    return {
        workspace: present(w), scope: manager ? 'team' : 'you',
        month: { credits: month.credits, jobs: month.jobs, failed: month.failed },
        daily: daily.map((d) => ({ day: d.day, credits: d.credits })),
        ...content,
    };
}

async function activity(userId, ref) {
    const w = await access(userId, ref, 'manage');
    const { rows } = await db.query(
        `SELECT a.id, a.action, a.details, a.created_at, u.display_name, a.actor_user_id FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id
         WHERE a.workspace_id = $1 ORDER BY a.id DESC LIMIT 100`,
        [w.id],
    );
    return rows.map((r) => ({ id: r.id, action: r.action, details: r.details, at: r.created_at, by: r.display_name || (r.actor_user_id ? `Member ${r.actor_user_id.slice(0, 4)}` : 'System') }));
}

// ---- deletion ------------------------------------------------------------------------------

// Everything a workspace holds. Later content types add themselves here.
async function purge(client, workspaceId) {
    const files = require('./files');
    const { rows } = await client.query('SELECT id FROM uploads WHERE workspace_id = $1 AND deleted_at IS NULL', [workspaceId]);
    const keys = [];
    for (const f of rows) keys.push(await files.discard(client, f.id));
    await client.query('UPDATE projects SET deleted_at = COALESCE(deleted_at, now()) WHERE workspace_id = $1', [workspaceId]);
    await client.query("UPDATE workflow_runs SET status = 'canceled', finished_at = now() WHERE organization_id = $1 AND status IN ('running', 'waiting_approval')", [workspaceId]);
    for (const table of ['media_tasks', 'workflow_schedules', 'workflow_runs', 'workflows', 'posts', 'publishing_queues', 'social_connections', 'social_oauth_states', 'social_profiles', 'hashtag_sets', 'brand_snippets', 'content_folders', 'brands']) {
        await client.query(`DELETE FROM ${table} WHERE organization_id = $1`, [workspaceId]);
    }
    await client.query('DELETE FROM organization_members WHERE organization_id = $1', [workspaceId]);
    await client.query('UPDATE workspace_invites SET revoked_at = COALESCE(revoked_at, now()), label = NULL WHERE organization_id = $1', [workspaceId]);
    await client.query("UPDATE organizations SET deleted_at = now(), name = 'deleted' WHERE id = $1", [workspaceId]);
    // For the caller to remove after committing.
    return keys;
}

async function destroy(userId, ref) {
    const w = await team(userId, ref, 'own');
    const keys = await db.tx(async (c) => {
        const { rows } = await c.query("SELECT 1 FROM generation_jobs WHERE workspace_id = $1 AND status IN ('queued','submitted','running') LIMIT 1", [w.id]);
        if (rows.length) throw conflict('Wait for the team\'s running generations to finish.', 'JOBS_RUNNING');
        await log(c, w.id, userId, 'workspace.delete');
        return purge(c, w.id);
    });
    await require('./deletions').now(keys);
}

async function displayName(userId) {
    const { rows: [u] } = await db.query('SELECT display_name FROM users WHERE id = $1', [userId]);
    return { displayName: u?.display_name || null };
}

async function setDisplayName(userId, name) {
    await db.query('UPDATE users SET display_name = $2, updated_at = now() WHERE id = $1', [userId, name || null]);
    return { displayName: name || null };
}

module.exports = {
    access, personal, list, create, update, members, invite, invites, revokeInvite, accept, updateMember, removeMember, transfer,
    assertWithinLimits, dashboard, activity, destroy, purge, log, displayName, setDisplayName, present, atLeast, ROLES,
};
