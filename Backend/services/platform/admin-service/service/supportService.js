'use strict';
// admin-service :: support desk — ticket service (multi-brand).
//
// One desk for every Baalvion site. Every function here takes an `access` object (see
// supportAccess.js): WHO is acting, with which role, for which brands. Scope is enforced in
// the SQL (never by filtering in JS) and single-ticket lookups answer 404 for a ticket in a
// brand the caller cannot see.
//
// All statements run inside one transaction that sets the same transaction-local
// `app.tenant_bypass` GUC as paymentRecordsService, because migration 006 puts RLS on
// admin.support_tickets. (That bypass only works for a DB role other than `baalvion_app`.)
//
// Every state change appends a row to admin.support_activity inside the same transaction, so
// there is no change without a history entry. Activity rows carry ids and field names only —
// never message bodies or customer contact details.

const { AppError } = require('../utils/errors');
const logger = require('../utils/logger');
const eventBus = require('../utils/eventBus');
const access = require('./supportAccess');
const sitesSvc = require('./supportSites');
const supportMail = require('./supportMail');

let _db;
function getDb() { if (!_db) _db = require('../models'); return _db; }

// ── Schema check (NOT a migration) ──────────────────────────────────────────────
// The desk never creates or alters tables while serving requests. Schema changes are applied
// only by the explicit, operator-run command "migrate:support" (scripts/migrateSupport.js;
// runbook: docs/support/MIGRATION_RUNBOOK.md). If the schema is not there every desk call
// answers 503 with that instruction. Only a positive result is cached, so the desk starts
// working on the next request after the operator has migrated.
let _schemaOk = false;
async function assertSchemaReady() {
    if (_schemaOk) return;
    const db = getDb();
    const schema = require('./supportSchema');
    const run = (sql, bind = []) => db.sequelize.query(sql, { type: db.Sequelize.QueryTypes.SELECT, bind });
    const absent = await schema.missing(run);
    if (absent.length) {
        logger.error({ missing: absent.slice(0, 10), event: 'support.schema_not_migrated' }, 'support schema not migrated');
        throw new AppError('SUPPORT_SCHEMA_NOT_MIGRATED',
            'The support desk database has not been migrated. An administrator must run the support migration (docs/support/MIGRATION_RUNBOOK.md).', 503);
    }
    const role = await schema.roleReport(run);
    if (role.problem) {
        logger.error({ dbUser: role.user, event: 'support.db_role_unusable' }, role.problem);
        throw new AppError('SUPPORT_DB_ROLE_UNUSABLE', 'The support desk database role is not usable. An administrator must follow docs/support/MIGRATION_RUNBOOK.md.', 503);
    }
    _schemaOk = true;
}
const ensureSchema = assertSchemaReady; // legacy name used by the sibling support modules


// ── Constants ───────────────────────────────────────────────────────────────────
const TICKET_STATUSES = ['open', 'pending', 'resolved', 'closed', 'escalated'];
const TICKET_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const TICKET_CATEGORIES = ['billing', 'technical', 'account', 'security', 'feature_request', 'abuse', 'other'];
const MAX_BODY_LEN = 20000;
const MAX_SUBJECT_LEN = 500;
const FINAL = new Set(['resolved', 'closed']);
// Escalation ladder. Level n hands the ticket to the role at index n-1.
const ESCALATION_ROLES = ['support_lead', 'support_manager', 'platform_admin'];
const MAX_ESCALATION = ESCALATION_ROLES.length;

// ── Transaction + history helpers ───────────────────────────────────────────────
/** Run `fn(q, t)` in one transaction with the platform scope declared. q(sql, bind) -> rows. */
function tx(fn) {
    const db = getDb();
    return db.sequelize.transaction(async (t) => {
        await db.sequelize.query("SELECT set_config('app.tenant_bypass', 'on', true)", { transaction: t });
        const q = (sql, bind = []) => db.sequelize.query(sql, { type: db.Sequelize.QueryTypes.SELECT, bind, transaction: t });
        return fn(q, t);
    });
}

function actorOf(acc) {
    return { actorType: 'staff', actorId: acc.userId, actorLabel: acc.label || acc.role };
}

/** Append to the immutable history. Details: ids / field names / enum values only. */
function record(q, { ticketId = null, siteId = null, actorType, actorId = null, actorLabel = null, action, details = {} }) {
    return q(
        `INSERT INTO admin.support_activity (ticket_id, site_id, actor_type, actor_id, actor_label, action, details)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
        [ticketId, siteId, actorType, actorId ? String(actorId) : null, actorLabel, action, JSON.stringify(details)],
    );
}

// Best-effort mirror into the shared platform audit log. Never breaks the caller.
async function writeAudit(action, { userId, resourceId, metadata, ipAddress }) {
    const db = getDb();
    try {
        await db.sequelize.query(
            `INSERT INTO auth.audit_logs (user_id, action, resource_type, resource_id, metadata, ip_address)
             VALUES ($1, $2, 'support_ticket', $3, $4, $5)`,
            { bind: [userId || null, action, resourceId != null ? String(resourceId) : null, JSON.stringify(metadata || {}), ipAddress || '0.0.0.0'] },
        );
    } catch (err) {
        logger.warn({ err: err.message, action, event: 'support.audit_write_failed' }, 'support audit write failed');
    }
}

function emit(type, payload) { eventBus.publish(type, payload).catch(() => {}); }

// ── Serializers ───────────────────────────────────────────────────────────────
function serializeTicket(r) {
    const meta = r.site_id ? sitesSvc.siteMeta(r.site_id) : null;
    return {
        id: String(r.id),
        ticketNumber: r.ticket_number,
        subject: r.subject,
        description: r.description || '',
        status: r.status,
        priority: r.priority,
        category: r.category,
        siteId: r.site_id || null,
        siteName: meta ? meta.name : (r.site_id || null),
        sourceHost: r.source_host || null,
        channel: r.channel || 'web',
        userId: r.requester_user_id ? String(r.requester_user_id) : null,
        userEmail: r.requester_email,
        userName: r.requester_name || '',
        orgId: r.org_id ? String(r.org_id) : null,
        orgName: r.org_name || null,
        assigneeId: r.assignee_id ? String(r.assignee_id) : null,
        assigneeName: r.assignee_name || null,
        tags: Array.isArray(r.tags) ? r.tags : [],
        escalationLevel: r.escalation_level || 0,
        escalatedToRole: r.escalated_to_role || null,
        escalatedAt: r.escalated_at || null,
        slaDeadline: r.sla_deadline || null,
        slaBreached: !!r.sla_breached,
        messageCount: r.message_count != null ? parseInt(r.message_count, 10) : 0,
        firstResponseAt: r.first_response_at || null,
        resolvedAt: r.resolved_at || null,
        closedAt: r.closed_at || null,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
    };
}

function serializeMessage(r) {
    const roleMap = { customer: 'user', agent: 'agent', system: 'system' };
    return {
        id: String(r.id), ticketId: String(r.ticket_id),
        authorId: r.author_id ? String(r.author_id) : '',
        authorName: r.author_name || '',
        authorRole: roleMap[r.author_type] || 'agent',
        body: r.body, isInternal: !!r.internal,
        channel: r.channel || 'web',
        attachments: Array.isArray(r.attachments) ? r.attachments : [],
        // Customer messages only: did it demonstrably come from the requester's mailbox? true for a
        // mailbox link or authenticated email; false for the web form and unauthenticated email.
        senderVerified: r.author_type === 'customer'
            ? !!(r.meta && (r.meta.via === 'mailbox_link' || r.meta.senderVerified === true))
            : null,
        createdAt: r.created_at,
    };
}

function serializeMacro(r) {
    return { id: String(r.id), name: r.name, body: r.body, category: r.category, siteId: r.site_id || null, usageCount: parseInt(r.usage_count, 10) || 0 };
}

const isUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v));
/** An account id: auth-service issues positive integers; UUIDs are accepted too. */
const isUserId = (v) => /^[1-9]\d{0,17}$/.test(String(v)) || isUuid(v);
const normEmail = (e) => String(e || '').trim().toLowerCase();
const MSG_COUNT = '(SELECT COUNT(*)::int FROM admin.support_messages m WHERE m.ticket_id = t.id) AS message_count';

// ── SLA ─────────────────────────────────────────────────────────────────────
// A first-response deadline exists ONLY if the owner configured hours for that priority,
// per site (support_site_settings.sla_hours) or globally (SUPPORT_SLA_HOURS_JSON). There are
// no built-in defaults: a service-level promise is a business decision, not ours to invent.
function envSla() {
    try { return sitesSvc.normalizeSla(JSON.parse(process.env.SUPPORT_SLA_HOURS_JSON || 'null')); } catch { return null; }
}
function slaDeadline(settings, priority, from = new Date()) {
    const table = (settings && settings.slaHours) || envSla();
    const h = table && table[priority];
    return h ? new Date(from.getTime() + h * 3600 * 1000) : null;
}

// ── Ticket creation (shared by web intake and inbound email) ───────────────────
/**
 * Create a ticket and its first customer message, with history. Runs inside the caller's
 * transaction. `site` must already be a registered, enabled site.
 */
async function createTicketTx(q, { siteId, sourceHost, settings, name, email, subject, body, category, channel, userId, emailMessageId, priority = 'medium', messageMeta = {} }) {
    const cat = TICKET_CATEGORIES.includes(category) ? category : 'other';
    const deadline = slaDeadline(settings, priority);
    const [ticket] = await q(
        `INSERT INTO admin.support_tickets
            (ticket_number, subject, description, status, priority, category, site_id, source_host, channel,
             requester_user_id, requester_email, requester_email_norm, requester_name, sla_deadline, last_customer_message_at)
         VALUES ('BV-' || lpad(nextval('admin.support_ticket_seq')::text, 6, '0'),
                 $1, $2, 'open', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW())
         RETURNING *`,
        [subject, body, priority, cat, siteId, sourceHost || null, channel, userId || null, email, normEmail(email), name || '', deadline],
    );
    await q(
        `INSERT INTO admin.support_messages (ticket_id, author_type, author_name, body, channel, email_message_id, meta)
         VALUES ($1, 'customer', $2, $3, $4, $5, $6::jsonb)`,
        [ticket.id, name || '', body, channel, emailMessageId || null, JSON.stringify(messageMeta)],
    );
    await record(q, {
        ticketId: ticket.id, siteId, actorType: channel === 'email' ? 'email' : 'customer',
        action: 'ticket.created', details: { channel, category: cat, priority, hasUser: !!userId, sla: !!deadline },
    });
    return ticket;
}

// ── Stats ───────────────────────────────────────────────────────────────────────
async function getStats(acc, { siteId } = {}) {
    await ensureSchema();
    access.assertCan(acc, 'ticket.read');
    const where = ['1=1']; const bind = [];
    access.scopeWhere(acc, where, bind);
    if (siteId) { assertRequestedSite(acc, siteId); bind.push(siteId); where.push(`t.site_id = $${bind.length}`); }
    return tx(async (q) => {
        const [s] = await q(`
            SELECT COUNT(*) FILTER (WHERE t.status = 'open') AS open_tickets,
                   COUNT(*) FILTER (WHERE t.status = 'pending') AS pending_tickets,
                   COUNT(*) FILTER (WHERE t.status = 'escalated') AS escalated_tickets,
                   COUNT(*) FILTER (WHERE t.resolved_at >= date_trunc('day', NOW())) AS resolved_today,
                   COUNT(*) FILTER (WHERE t.sla_breached AND t.status NOT IN ('resolved','closed')) AS sla_breached,
                   COALESCE(AVG(EXTRACT(EPOCH FROM (t.first_response_at - t.created_at)) * 1000) FILTER (WHERE t.first_response_at IS NOT NULL), 0) AS avg_first_response_ms,
                   COALESCE(AVG(EXTRACT(EPOCH FROM (t.resolved_at - t.created_at)) * 1000) FILTER (WHERE t.resolved_at IS NOT NULL), 0) AS avg_resolution_ms
            FROM admin.support_tickets t WHERE ${where.join(' AND ')}`, bind);
        const fb = [...bind];
        const fwhere = where.map((w) => w.replace(/t\.site_id/g, 'f.site_id'));
        const [c] = await q(`SELECT AVG(f.rating)::float AS csat, COUNT(*)::int AS n FROM admin.support_feedback f WHERE ${fwhere.join(' AND ')}`, fb);
        return {
            openTickets: parseInt(s.open_tickets, 10) || 0,
            pendingTickets: parseInt(s.pending_tickets, 10) || 0,
            escalatedTickets: parseInt(s.escalated_tickets, 10) || 0,
            resolvedToday: parseInt(s.resolved_today, 10) || 0,
            avgFirstResponseMs: Math.round(parseFloat(s.avg_first_response_ms) || 0),
            avgResolutionMs: Math.round(parseFloat(s.avg_resolution_ms) || 0),
            slaBreached: parseInt(s.sla_breached, 10) || 0,
            csat: c && c.n > 0 ? Math.round(c.csat * 100) / 100 : null,
            csatResponses: c ? c.n : 0,
        };
    });
}

function assertRequestedSite(acc, siteId) {
    if (!access.canSeeSite(acc, siteId)) throw new AppError('FORBIDDEN', 'You do not have access to that site', 403);
}

// ── List ────────────────────────────────────────────────────────────────────────
async function listTickets(acc, { page = 1, limit = 50, status, priority, category, assigneeId, search, siteId, escalated, mine } = {}) {
    await ensureSchema();
    access.assertCan(acc, 'ticket.read');
    const offset = (page - 1) * limit;
    const where = ['1=1']; const bind = [];
    access.scopeWhere(acc, where, bind);

    if (siteId && siteId !== 'all') { assertRequestedSite(acc, siteId); bind.push(siteId); where.push(`t.site_id = $${bind.length}`); }
    if (status && status !== 'all') {
        if (!TICKET_STATUSES.includes(status)) throw new AppError('VALIDATION_ERROR', `Invalid status filter; allowed: ${TICKET_STATUSES.join(', ')}`, 400);
        bind.push(status); where.push(`t.status = $${bind.length}`);
    }
    if (priority && priority !== 'all') {
        if (!TICKET_PRIORITIES.includes(priority)) throw new AppError('VALIDATION_ERROR', `Invalid priority filter; allowed: ${TICKET_PRIORITIES.join(', ')}`, 400);
        bind.push(priority); where.push(`t.priority = $${bind.length}`);
    }
    if (category && category !== 'all') {
        if (!TICKET_CATEGORIES.includes(category)) throw new AppError('VALIDATION_ERROR', `Invalid category filter; allowed: ${TICKET_CATEGORIES.join(', ')}`, 400);
        bind.push(category); where.push(`t.category = $${bind.length}`);
    }
    if (mine === true || mine === 'true') { bind.push(acc.userId); where.push(`t.assignee_id = $${bind.length}`); }
    else if (assigneeId) { bind.push(assigneeId); where.push(`t.assignee_id = $${bind.length}`); }
    if (escalated === true || escalated === 'true') {
        where.push('t.escalation_level > 0');
        // "My escalations": a lead only sees what is at their rung or below; platform sees all.
        if (!acc.platform) {
            const rank = access.ROLE_RANK[acc.role];
            const roles = ESCALATION_ROLES.filter((r) => (access.ROLE_RANK[r] || 0) <= rank);
            bind.push(roles); where.push(`t.escalated_to_role = ANY($${bind.length}::text[])`);
        }
    }
    if (search) {
        const like = `%${String(search).replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
        bind.push(like);
        const n = bind.length;
        where.push(`(t.subject ILIKE $${n} OR t.requester_email ILIKE $${n} OR t.requester_name ILIKE $${n} OR t.ticket_number ILIKE $${n})`);
    }
    const whereSql = where.join(' AND ');
    return tx(async (q) => {
        // Sequential on purpose: one transaction = one client, which cannot run two queries at once.
        const rows = await q(`SELECT t.*, ${MSG_COUNT} FROM admin.support_tickets t WHERE ${whereSql}
               ORDER BY t.updated_at DESC LIMIT $${bind.length + 1} OFFSET $${bind.length + 2}`, [...bind, limit, offset]);
        const [{ count }] = await q(`SELECT COUNT(*)::int AS count FROM admin.support_tickets t WHERE ${whereSql}`, bind);
        return { items: rows.map(serializeTicket), total: count, page, limit };
    });
}

// ── Get ticket (scope-checked; the viewing is itself recorded) ────────────────────
async function loadTicket(q, acc, ticketId, { lock = false } = {}) {
    if (!isUuid(ticketId)) throw new AppError('NOT_FOUND', 'Ticket not found', 404);
    const [row] = await q(`SELECT t.*, ${MSG_COUNT} FROM admin.support_tickets t WHERE t.id = $1 ${lock ? 'FOR UPDATE OF t' : ''}`, [ticketId]);
    if (!row) throw new AppError('NOT_FOUND', 'Ticket not found', 404);
    access.assertSiteVisible(acc, row.site_id);
    return row;
}

async function getTicket(acc, ticketId, { recordView = true } = {}) {
    await ensureSchema();
    access.assertCan(acc, 'ticket.read');
    return tx(async (q) => {
        const row = await loadTicket(q, acc, ticketId);
        if (recordView) await record(q, { ticketId: row.id, siteId: row.site_id, ...actorOf(acc), action: 'ticket.viewed' });
        return serializeTicket(row);
    });
}

async function listMessages(acc, ticketId) {
    await ensureSchema();
    access.assertCan(acc, 'ticket.read');
    return tx(async (q) => {
        await loadTicket(q, acc, ticketId);
        const rows = await q(
            `SELECT id, ticket_id, author_type, author_id, author_name, body, internal, channel, attachments, meta, created_at
               FROM admin.support_messages WHERE ticket_id = $1 ORDER BY created_at ASC`, [ticketId]);
        return rows.map(serializeMessage);
    });
}

async function listActivity(acc, ticketId) {
    await ensureSchema();
    access.assertCan(acc, 'activity.read');
    return tx(async (q) => {
        await loadTicket(q, acc, ticketId);
        const rows = await q(
            `SELECT id, actor_type, actor_id, actor_label, action, details, created_at
               FROM admin.support_activity WHERE ticket_id = $1 ORDER BY id ASC`, [ticketId]);
        return rows.map((r) => ({
            id: String(r.id), actorType: r.actor_type, actorId: r.actor_id, actorLabel: r.actor_label,
            action: r.action, details: r.details || {}, createdAt: r.created_at,
        }));
    });
}

// ── Agent reply / internal note ─────────────────────────────────────────────────
async function addMessage(acc, ticketId, { body, isInternal }, ipAddress) {
    await ensureSchema();
    const internal = isInternal === true;
    access.assertCan(acc, internal ? 'ticket.note' : 'ticket.reply');
    const text = typeof body === 'string' ? body.trim() : '';
    if (!text) throw new AppError('VALIDATION_ERROR', 'Message body is required', 400);
    if (text.length > MAX_BODY_LEN) throw new AppError('VALIDATION_ERROR', `Message body must be at most ${MAX_BODY_LEN} chars`, 400);

    const { message, ticket } = await tx(async (q) => {
        const t = await loadTicket(q, acc, ticketId, { lock: true });
        if (t.anonymized_at) throw new AppError('CONFLICT', 'This ticket was anonymized and is read-only', 409);
        const [m] = await q(
            `INSERT INTO admin.support_messages (ticket_id, author_type, author_id, author_name, body, internal, channel)
             VALUES ($1, 'agent', $2, $3, $4, $5, 'web')
             RETURNING id, ticket_id, author_type, author_id, author_name, body, internal, channel, attachments, created_at`,
            [ticketId, acc.userId, acc.label || 'Support', text, internal]);
        const first = !internal && !t.first_response_at;
        const toPending = !internal && t.status === 'open';
        await q(`UPDATE admin.support_tickets SET updated_at = NOW(),
                    first_response_at = CASE WHEN $2 THEN NOW() ELSE first_response_at END,
                    status = CASE WHEN $3 THEN 'pending' ELSE status END WHERE id = $1`, [ticketId, first, toPending]);
        await record(q, { ticketId, siteId: t.site_id, ...actorOf(acc), action: internal ? 'note.added' : 'reply.sent', details: { messageId: m.id, firstResponse: first } });
        return { message: m, ticket: t };
    });

    // Customer email goes out after the commit; an email failure never rolls the reply back.
    let delivery = null;
    if (!internal && ticket.site_id) {
        delivery = await supportMail.sendAgentReply(ticket, { body: text, agentLabel: acc.label });
        const db = getDb();
        await db.sequelize.query(
            'UPDATE admin.support_messages SET email_message_id = COALESCE($2, email_message_id), meta = meta || $3::jsonb WHERE id = $1',
            { bind: [message.id, delivery.messageId ? String(delivery.messageId).replace(/^<|>$/g, '').split('@')[0] : null, JSON.stringify({ emailDelivered: !!delivery.delivered })] },
        ).catch((err) => logger.warn({ err: err.message, event: 'support.message_id_store_failed' }, 'could not store outbound message id'));
    }
    writeAudit(internal ? 'support.note_added' : 'support.reply_sent', { userId: acc.userId, resourceId: ticketId, metadata: { siteId: ticket.site_id, ticketNumber: ticket.ticket_number }, ipAddress });
    emit(internal ? 'support.note_added' : 'support.reply_sent', { ticketId: String(ticketId), siteId: ticket.site_id });
    return { ...serializeMessage(message), emailDelivered: delivery ? !!delivery.delivered : null };
}

// ── Update ──────────────────────────────────────────────────────────────────────
async function assertAssignable(q, siteId, assigneeId) {
    const [a] = await q(
        `SELECT a.user_id, a.display_name, a.email, a.role, a.status, a.all_sites,
                EXISTS (SELECT 1 FROM admin.support_agent_sites s WHERE s.user_id = a.user_id AND s.site_id = $2) AS has_site
           FROM admin.support_agents a WHERE a.user_id = $1`, [assigneeId, siteId]);
    if (!a || a.status !== 'active' || a.role === 'support_readonly' || !(a.all_sites || a.has_site)) {
        throw new AppError('VALIDATION_ERROR', 'That person is not an active support agent for this ticket\'s site', 400);
    }
    return a;
}

async function updateTicket(acc, ticketId, patch, ipAddress) {
    await ensureSchema();
    access.assertCan(acc, 'ticket.update');
    const changed = {};
    const result = await tx(async (q) => {
        const t = await loadTicket(q, acc, ticketId, { lock: true });
        const sets = []; const bind = [];
        const set = (col, val) => { bind.push(val); sets.push(`${col} = $${bind.length}`); };

        if (patch.status !== undefined) {
            const status = String(patch.status).trim();
            if (!TICKET_STATUSES.includes(status)) throw new AppError('VALIDATION_ERROR', `Invalid status; allowed: ${TICKET_STATUSES.join(', ')}`, 400);
            if (status === 'escalated') throw new AppError('VALIDATION_ERROR', 'Use the escalate action to escalate a ticket', 400);
            const toFinal = FINAL.has(status); const wasFinal = FINAL.has(t.status);
            if (toFinal) access.assertCan(acc, 'ticket.close');
            if (wasFinal && !toFinal) access.assertCan(acc, 'ticket.reopen');
            if (status !== t.status) {
                set('status', status); changed.status = { from: t.status, to: status };
                if (toFinal && !t.resolved_at) sets.push('resolved_at = NOW()');
                if (status === 'closed' && !t.closed_at) sets.push('closed_at = NOW()');
                if (!toFinal && wasFinal) { sets.push('resolved_at = NULL'); sets.push('closed_at = NULL'); }
            }
        }
        if (patch.priority !== undefined) {
            const priority = String(patch.priority).trim();
            if (!TICKET_PRIORITIES.includes(priority)) throw new AppError('VALIDATION_ERROR', `Invalid priority; allowed: ${TICKET_PRIORITIES.join(', ')}`, 400);
            if (priority !== t.priority) { set('priority', priority); changed.priority = { from: t.priority, to: priority }; }
        }
        if (patch.assigneeId !== undefined) {
            const to = patch.assigneeId == null || String(patch.assigneeId).trim() === '' ? null : String(patch.assigneeId).trim();
            const claimingSelf = to === acc.userId;
            if (!claimingSelf) access.assertCan(acc, 'ticket.assign');
            if (to) {
                const a = claimingSelf && acc.platform ? { display_name: acc.label } : await assertAssignable(q, t.site_id, to);
                set('assignee_id', to); set('assignee_name', a.display_name || a.email || null);
            } else { set('assignee_id', null); set('assignee_name', null); }
            changed.assignee = { from: t.assignee_id, to };
        }
        if (patch.tags !== undefined) {
            if (!Array.isArray(patch.tags)) throw new AppError('VALIDATION_ERROR', 'tags must be an array of strings', 400);
            const tags = patch.tags.map((x) => String(x).trim().slice(0, 64)).filter(Boolean).slice(0, 50);
            bind.push(JSON.stringify(tags)); sets.push(`tags = $${bind.length}::jsonb`); changed.tags = { count: tags.length };
        }
        if (!sets.length && !Object.keys(changed).length) {
            throw new AppError('VALIDATION_ERROR', 'No updatable fields provided (status, priority, assigneeId, tags)', 400);
        }
        sets.push('updated_at = NOW()');
        bind.push(ticketId);
        const [row] = await q(`UPDATE admin.support_tickets t SET ${sets.join(', ')} WHERE t.id = $${bind.length}
                               RETURNING t.*, ${MSG_COUNT}`, bind);
        if (changed.status) await record(q, { ticketId, siteId: t.site_id, ...actorOf(acc), action: 'status.changed', details: changed.status });
        if (changed.priority) await record(q, { ticketId, siteId: t.site_id, ...actorOf(acc), action: 'priority.changed', details: changed.priority });
        if (changed.assignee) await record(q, { ticketId, siteId: t.site_id, ...actorOf(acc), action: changed.assignee.to ? 'ticket.assigned' : 'ticket.unassigned', details: changed.assignee });
        if (changed.tags) await record(q, { ticketId, siteId: t.site_id, ...actorOf(acc), action: 'tags.changed', details: changed.tags });
        return row;
    });
    if (changed.status && FINAL.has(changed.status.to) && !FINAL.has(changed.status.from)) {
        supportMail.sendFeedbackRequest(result).catch(() => {});
    }
    writeAudit('support.ticket_updated', { userId: acc.userId, resourceId: ticketId, metadata: { siteId: result.site_id, fields: Object.keys(changed) }, ipAddress });
    return serializeTicket(result);
}

async function assignTicket(acc, ticketId, { assigneeId }, ipAddress) {
    if (assigneeId == null || String(assigneeId).trim() === '') throw new AppError('VALIDATION_ERROR', 'assigneeId is required', 400);
    return updateTicket(acc, ticketId, { assigneeId }, ipAddress);
}

// ── Revoke customer access links ────────────────────────────────────────────────
// Kills every access link issued so far for this ticket (forwarded email, shared computer,
// a customer who reports a leak). Links are derived from (ticket, expiry, access_epoch); bumping
// the epoch invalidates all of them at once. The customer keeps working by email, and the next
// email we send carries a fresh link. No reason text is stored in the history.
async function revokeCustomerAccess(acc, ticketId, ipAddress) {
    await ensureSchema();
    access.assertCan(acc, 'ticket.revoke_access');
    const out = await tx(async (q) => {
        const t = await loadTicket(q, acc, ticketId, { lock: true });
        const [row] = await q('UPDATE admin.support_tickets SET access_epoch = access_epoch + 1, updated_at = NOW() WHERE id = $1 RETURNING access_epoch', [t.id]);
        await record(q, { ticketId: t.id, siteId: t.site_id, ...actorOf(acc), action: 'access.revoked', details: { epoch: row.access_epoch } });
        return { siteId: t.site_id, epoch: row.access_epoch };
    });
    writeAudit('support.access_revoked', { userId: acc.userId, resourceId: ticketId, metadata: { siteId: out.siteId }, ipAddress });
    return { revoked: true };
}

// ── Escalate ────────────────────────────────────────────────────────────────────
// Each call moves the ticket one rung up: lead -> manager -> platform admin. A reason is
// mandatory — it is the evidence of why a customer's issue went up the chain.
async function escalateTicket(acc, ticketId, reason, ipAddress) {
    await ensureSchema();
    access.assertCan(acc, 'ticket.escalate');
    const why = typeof reason === 'string' ? reason.trim() : '';
    if (!why) throw new AppError('VALIDATION_ERROR', 'A reason is required to escalate a ticket', 400);
    if (why.length > 2000) throw new AppError('VALIDATION_ERROR', 'Reason must be at most 2000 chars', 400);
    const out = await tx(async (q) => {
        const t = await loadTicket(q, acc, ticketId, { lock: true });
        if (FINAL.has(t.status)) throw new AppError('CONFLICT', 'A resolved or closed ticket cannot be escalated; reopen it first', 409);
        if (t.escalation_level >= MAX_ESCALATION) throw new AppError('CONFLICT', 'Ticket is already at the highest escalation level', 409);
        const level = t.escalation_level + 1;
        const toRole = ESCALATION_ROLES[level - 1];
        const [row] = await q(
            `UPDATE admin.support_tickets t SET status = 'escalated', escalation_level = $2, escalated_to_role = $3,
                    escalated_at = NOW(), updated_at = NOW(),
                    priority = CASE WHEN priority IN ('low','medium') THEN 'high' ELSE priority END
              WHERE t.id = $1 RETURNING t.*, ${MSG_COUNT}`, [ticketId, level, toRole]);
        await q(`INSERT INTO admin.support_messages (ticket_id, author_type, author_id, author_name, body, internal)
                 VALUES ($1, 'system', $2, $3, $4, TRUE)`, [ticketId, acc.userId, acc.label || 'System', `Escalated to ${toRole} (level ${level}): ${why}`]);
        await record(q, { ticketId, siteId: t.site_id, ...actorOf(acc), action: 'ticket.escalated', details: { level, toRole, auto: false } });
        return row;
    });
    writeAudit('support.ticket_escalated', { userId: acc.userId, resourceId: ticketId, metadata: { siteId: out.site_id, level: out.escalation_level }, ipAddress });
    emit('support.ticket_escalated', { ticketId: String(ticketId), siteId: out.site_id, level: out.escalation_level, toRole: out.escalated_to_role });
    logger.warn({ ticketId, level: out.escalation_level, event: 'support.ticket_escalated' }, 'Support ticket escalated');
    return serializeTicket(out);
}

// ── Close ───────────────────────────────────────────────────────────────────────
async function closeTicket(acc, ticketId, resolution, ipAddress) {
    await ensureSchema();
    access.assertCan(acc, 'ticket.close');
    const text = typeof resolution === 'string' ? resolution.trim() : '';
    const out = await tx(async (q) => {
        const t = await loadTicket(q, acc, ticketId, { lock: true });
        const [row] = await q(
            `UPDATE admin.support_tickets t SET status = 'closed', resolved_at = COALESCE(resolved_at, NOW()),
                    closed_at = COALESCE(closed_at, NOW()), updated_at = NOW()
              WHERE t.id = $1 RETURNING t.*, ${MSG_COUNT}`, [ticketId]);
        if (text) {
            await q(`INSERT INTO admin.support_messages (ticket_id, author_type, author_id, author_name, body, internal)
                     VALUES ($1, 'system', $2, $3, $4, TRUE)`, [ticketId, acc.userId, acc.label || 'System', `Ticket closed: ${text}`]);
        }
        await record(q, { ticketId, siteId: t.site_id, ...actorOf(acc), action: 'ticket.closed', details: { from: t.status, hasResolutionNote: !!text } });
        return { row, wasFinal: FINAL.has(t.status) };
    });
    if (!out.wasFinal) supportMail.sendFeedbackRequest(out.row).catch(() => {});
    writeAudit('support.ticket_closed', { userId: acc.userId, resourceId: ticketId, metadata: { siteId: out.row.site_id }, ipAddress });
    return serializeTicket(out.row);
}

// ── SLA sweep (called on a timer when SUPPORT_SLA_SWEEP_MS is set) ───────────────
// Marks overdue first responses as breached. With SUPPORT_SLA_AUTO_ESCALATE=on it also
// escalates one rung, recorded as a SYSTEM action so history shows it was automatic.
async function runSlaSweep() {
    await ensureSchema();
    const auto = process.env.SUPPORT_SLA_AUTO_ESCALATE === 'on';
    return tx(async (q) => {
        const due = await q(
            `UPDATE admin.support_tickets t SET sla_breached = TRUE, updated_at = NOW()
              WHERE t.sla_breached = FALSE AND t.sla_deadline IS NOT NULL AND t.sla_deadline < NOW()
                AND t.first_response_at IS NULL AND t.status IN ('open','pending','escalated')
              RETURNING t.id, t.site_id, t.escalation_level`);
        let escalated = 0;
        for (const r of due) {
            await record(q, { ticketId: r.id, siteId: r.site_id, actorType: 'system', action: 'sla.breached' });
            if (auto && r.escalation_level < MAX_ESCALATION) {
                const level = r.escalation_level + 1;
                await q(`UPDATE admin.support_tickets SET status = 'escalated', escalation_level = $2, escalated_to_role = $3, escalated_at = NOW() WHERE id = $1`, [r.id, level, ESCALATION_ROLES[level - 1]]);
                await q(`INSERT INTO admin.support_messages (ticket_id, author_type, author_name, body, internal) VALUES ($1, 'system', 'System', $2, TRUE)`, [r.id, `Auto-escalated to ${ESCALATION_ROLES[level - 1]}: first-response deadline missed`]);
                await record(q, { ticketId: r.id, siteId: r.site_id, actorType: 'system', action: 'ticket.escalated', details: { level, toRole: ESCALATION_ROLES[level - 1], auto: true } });
                escalated += 1;
            }
        }
        return { breached: due.length, escalated };
    });
}

// ── Customer timeline ───────────────────────────────────────────────────────────
// Tickets are filtered to the caller's brands. Login/security events from auth.audit_logs
// span every brand, so they are returned only to all-sites staff.
async function getCustomerTimeline(acc, userId) {
    await ensureSchema();
    access.assertCan(acc, 'customer.timeline');
    if (!isUserId(userId)) throw new AppError('NOT_FOUND', 'User not found', 404);
    const db = getDb();
    const where = ['t.requester_user_id = $1']; const bind = [userId];
    access.scopeWhere(acc, where, bind);
    const tickets = await tx((q) => q(`SELECT t.*, ${MSG_COUNT} FROM admin.support_tickets t WHERE ${where.join(' AND ')} ORDER BY t.created_at DESC LIMIT 50`, bind));
    if (!acc.all && tickets.length === 0) throw new AppError('NOT_FOUND', 'User not found', 404);

    const [user] = await db.sequelize.query(
        `SELECT u.id, u.email, u.full_name, u.created_at,
                (SELECT MAX(s.last_seen_at) FROM auth.sessions s WHERE s.user_id = u.id) AS last_active_at
           FROM auth.users u WHERE u.id::text = $1`, { type: db.Sequelize.QueryTypes.SELECT, bind: [userId] });
    if (!user) throw new AppError('NOT_FOUND', 'User not found', 404);

    const TYPE = { 'user.login': 'auth', 'user.login_failed': 'security', 'user.logout': 'auth', 'session.revoked': 'security',
        'user.suspended': 'account', 'user.unsuspended': 'account', 'user.updated': 'account', 'admin.impersonation_started': 'security' };
    const events = acc.all ? (await db.sequelize.query(
        `SELECT id, action, metadata, created_at FROM auth.audit_logs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
        { type: db.Sequelize.QueryTypes.SELECT, bind: [userId] })).map((r) => ({ id: String(r.id), type: TYPE[r.action] || 'account', action: r.action, meta: r.metadata || {}, createdAt: r.created_at })) : [];

    await tx((q) => record(q, { ...actorOf(acc), action: 'customer.timeline_viewed', details: { subjectUserId: userId } }));
    return {
        userId: String(user.id), email: user.email, name: user.full_name || '', plan: 'free',
        signedUpAt: user.created_at, lastActiveAt: user.last_active_at || user.created_at,
        events, tickets: tickets.map(serializeTicket), payments: [],
    };
}

// ── Macros (brand-scoped; site_id NULL = global, managed by all-sites staff only) ───
function macroScope(acc, where, bind) {
    if (acc.all) return;
    bind.push(acc.siteIds);
    where.push(`(m.site_id IS NULL OR m.site_id = ANY($${bind.length}::text[]))`);
}

async function listMacros(acc, { siteId } = {}) {
    await ensureSchema();
    access.assertCan(acc, 'macro.read');
    const where = ['1=1']; const bind = [];
    macroScope(acc, where, bind);
    if (siteId) { assertRequestedSite(acc, siteId); bind.push(siteId); where.push(`(m.site_id IS NULL OR m.site_id = $${bind.length})`); }
    const rows = await tx((q) => q(`SELECT m.* FROM admin.support_macros m WHERE ${where.join(' AND ')} ORDER BY m.created_at DESC`, bind));
    return rows.map(serializeMacro);
}

function assertMacroSite(acc, siteId) {
    if (siteId == null) { if (!acc.all) throw new AppError('FORBIDDEN', 'Only all-sites staff can manage global macros', 403); return; }
    if (!sitesSvc.siteMeta(siteId)) throw new AppError('VALIDATION_ERROR', `"${siteId}" is not a registered site`, 400);
    assertRequestedSite(acc, siteId);
}

async function createMacro(acc, { name, body, category, siteId }, ipAddress) {
    await ensureSchema();
    access.assertCan(acc, 'macro.manage');
    const n = typeof name === 'string' ? name.trim() : ''; const b = typeof body === 'string' ? body.trim() : '';
    if (!n || n.length > 255) throw new AppError('VALIDATION_ERROR', 'Macro name is required (max 255 chars)', 400);
    if (!b) throw new AppError('VALIDATION_ERROR', 'Macro body is required', 400);
    if (b.length > MAX_BODY_LEN) throw new AppError('VALIDATION_ERROR', `Macro body must be at most ${MAX_BODY_LEN} chars`, 400);
    const site = siteId || null; assertMacroSite(acc, site);
    const cat = category != null && String(category).trim() ? String(category).trim().slice(0, 100) : 'general';
    const row = await tx(async (q) => {
        const [m] = await q('INSERT INTO admin.support_macros (name, body, category, site_id) VALUES ($1,$2,$3,$4) RETURNING *', [n, b, cat, site]);
        await record(q, { siteId: site, ...actorOf(acc), action: 'macro.created', details: { macroId: m.id } });
        return m;
    });
    writeAudit('support.macro_created', { userId: acc.userId, resourceId: row.id, metadata: { siteId: site }, ipAddress });
    return serializeMacro(row);
}

async function updateMacro(acc, macroId, patch, ipAddress) {
    await ensureSchema();
    access.assertCan(acc, 'macro.manage');
    const row = await tx(async (q) => {
        if (!isUuid(macroId)) throw new AppError('NOT_FOUND', 'Macro not found', 404);
        const [cur] = await q('SELECT * FROM admin.support_macros WHERE id = $1', [macroId]);
        if (!cur) throw new AppError('NOT_FOUND', 'Macro not found', 404);
        if (!(cur.site_id ? access.canSeeSite(acc, cur.site_id) : acc.all)) throw new AppError('NOT_FOUND', 'Macro not found', 404);
        const sets = []; const bind = [];
        if (patch.name !== undefined) { const v = String(patch.name).trim(); if (!v || v.length > 255) throw new AppError('VALIDATION_ERROR', 'Macro name must be 1-255 chars', 400); bind.push(v); sets.push(`name = $${bind.length}`); }
        if (patch.body !== undefined) { const v = String(patch.body).trim(); if (!v) throw new AppError('VALIDATION_ERROR', 'Macro body cannot be empty', 400); if (v.length > MAX_BODY_LEN) throw new AppError('VALIDATION_ERROR', `Macro body must be at most ${MAX_BODY_LEN} chars`, 400); bind.push(v); sets.push(`body = $${bind.length}`); }
        if (patch.category !== undefined) { bind.push(patch.category != null && String(patch.category).trim() ? String(patch.category).trim().slice(0, 100) : 'general'); sets.push(`category = $${bind.length}`); }
        if (!sets.length) throw new AppError('VALIDATION_ERROR', 'No updatable fields provided (name, body, category)', 400);
        sets.push('updated_at = NOW()'); bind.push(macroId);
        const [m] = await q(`UPDATE admin.support_macros SET ${sets.join(', ')} WHERE id = $${bind.length} RETURNING *`, bind);
        await record(q, { siteId: cur.site_id, ...actorOf(acc), action: 'macro.updated', details: { macroId } });
        return m;
    });
    writeAudit('support.macro_updated', { userId: acc.userId, resourceId: macroId, metadata: {}, ipAddress });
    return serializeMacro(row);
}

async function deleteMacro(acc, macroId, ipAddress) {
    await ensureSchema();
    access.assertCan(acc, 'macro.manage');
    await tx(async (q) => {
        if (!isUuid(macroId)) throw new AppError('NOT_FOUND', 'Macro not found', 404);
        const [cur] = await q('SELECT * FROM admin.support_macros WHERE id = $1', [macroId]);
        if (!cur || !(cur.site_id ? access.canSeeSite(acc, cur.site_id) : acc.all)) throw new AppError('NOT_FOUND', 'Macro not found', 404);
        await q('DELETE FROM admin.support_macros WHERE id = $1', [macroId]);
        await record(q, { siteId: cur.site_id, ...actorOf(acc), action: 'macro.deleted', details: { macroId } });
    });
    writeAudit('support.macro_deleted', { userId: acc.userId, resourceId: macroId, metadata: {}, ipAddress });
    return { id: String(macroId), deleted: true };
}

module.exports = {
    revokeCustomerAccess, ensureSchema, tx, record, createTicketTx, serializeTicket, serializeMessage, normEmail, writeAudit, emit, loadTicket,
    TICKET_STATUSES, TICKET_PRIORITIES, TICKET_CATEGORIES, MAX_BODY_LEN, MAX_SUBJECT_LEN, FINAL, ESCALATION_ROLES, isUuid, isUserId,
    getStats, listTickets, getTicket, listMessages, listActivity,
    addMessage, updateTicket, assignTicket, escalateTicket, closeTicket, runSlaSweep,
    getCustomerTimeline,
    listMacros, createMacro, updateMacro, deleteMacro,
};
