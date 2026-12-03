'use strict';
// admin-service :: support desk — database schema CHECK (never a change).
//
// The service no longer creates or alters tables while serving requests. Schema changes are
// applied only by the explicit command `pnpm --filter admin-service migrate:support`
// (scripts/migrateSupport.js), which an operator runs on purpose, after a backup. This file
// answers one question — "is the schema the code expects actually there?" — and is shared by
// the service (fail with a clear 503 if not) and by that command (`--status`).

// table -> columns the code relies on (post migration 003 + 010).
const REQUIRED_COLUMNS = {
    support_tickets: [
        'id', 'ticket_number', 'subject', 'status', 'priority', 'category', 'requester_email', 'requester_name',
        'assignee_id', 'sla_deadline', 'created_at', 'updated_at',
        'site_id', 'source_host', 'requester_email_norm', 'escalation_level', 'escalated_to_role', 'escalated_at',
        'closed_at', 'last_customer_message_at', 'anonymized_at', 'access_epoch',
    ],
    support_messages: ['id', 'ticket_id', 'author_type', 'body', 'internal', 'attachments', 'channel', 'email_message_id', 'meta'],
    support_macros: ['id', 'name', 'body', 'site_id'],
    support_agents: ['user_id', 'email', 'role', 'all_sites', 'status'],
    support_agent_sites: ['user_id', 'site_id'],
    support_site_settings: ['site_id', 'enabled', 'support_email', 'sla_hours', 'auto_ack'],
    support_activity: ['id', 'ticket_id', 'site_id', 'actor_type', 'actor_id', 'action', 'details', 'created_at'],
    support_feedback: ['ticket_id', 'site_id', 'rating', 'comment'],
    support_inbound_emails: ['message_id', 'status', 'ticket_id', 'site_id'],
};

// Columns holding an account id. auth.users.id is BIGINT, so a UUID column refuses real accounts.
const USER_ID_COLUMNS = {
    support_tickets: ['requester_user_id', 'assignee_id'], support_messages: ['author_id'],
    support_agents: ['user_id', 'created_by'], support_agent_sites: ['user_id'], support_site_settings: ['updated_by'],
};

/**
 * @param {(sql: string, params?: any[]) => Promise<any[]>} query  runs a read-only SELECT, returns rows
 * @returns {Promise<string[]>} human-readable list of what is missing (empty = ready)
 */
async function missing(query) {
    const tables = Object.keys(REQUIRED_COLUMNS);
    const cols = await query(
        `SELECT table_name, column_name, data_type FROM information_schema.columns
          WHERE table_schema = 'admin' AND table_name = ANY($1::text[])`, [tables]);
    const have = {};
    for (const r of cols) (have[r.table_name] = have[r.table_name] || new Set()).add(r.column_name);
    const out = [];
    for (const r of cols) {
        if ((USER_ID_COLUMNS[r.table_name] || []).includes(r.column_name) && r.data_type !== 'text') out.push(`column admin.${r.table_name}.${r.column_name} as text (is ${r.data_type})`);
    }
    for (const t of tables) {
        if (!have[t]) { out.push(`table admin.${t}`); continue; }
        for (const c of REQUIRED_COLUMNS[t]) if (!have[t].has(c)) out.push(`column admin.${t}.${c}`);
    }
    const [seq] = await query("SELECT to_regclass('admin.support_ticket_seq') IS NOT NULL AS ok");
    if (!seq.ok) out.push('sequence admin.support_ticket_seq');
    const trg = await query(
        `SELECT tgname FROM pg_trigger WHERE tgname IN ('support_activity_no_change','support_activity_no_truncate') AND NOT tgisinternal`);
    const haveTrg = new Set(trg.map((r) => r.tgname));
    if (have.support_activity) {
        for (const n of ['support_activity_no_change', 'support_activity_no_truncate']) if (!haveTrg.has(n)) out.push(`trigger ${n} (history immutability)`);
    }
    return out;
}

/**
 * Can the connected role actually use the desk? Migration 006 puts forced row-level security on
 * support_tickets and refuses the desk's all-brands scope to the role named "baalvion_app". For
 * that role (unless it is a superuser or has BYPASSRLS) the desk would not error: it would look
 * EMPTY and refuse new tickets. Say so loudly instead.
 * @returns {Promise<{user:string, superuser:boolean, bypassRls:boolean, ownsHistory:boolean, rls:boolean, problem:string|null}>}
 */
async function roleReport(query) {
    const [r] = await query(
        `SELECT current_user::text AS "user", r.rolsuper AS superuser, r.rolbypassrls AS "bypassRls",
                COALESCE((SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = to_regclass('admin.support_tickets')), FALSE) AS rls,
                COALESCE((SELECT pg_has_role(c.relowner, 'MEMBER') FROM pg_class c WHERE c.oid = to_regclass('admin.support_activity')), FALSE) AS "ownsHistory"
           FROM pg_roles r WHERE r.rolname = current_user`);
    const blocked = r.rls && r.user === 'baalvion_app' && !r.superuser && !r.bypassRls;
    return {
        ...r,
        problem: blocked
            ? 'role "baalvion_app" is refused the desk scope by the row-level-security policy of migration 006: the desk would appear empty and reject new tickets'
            : null,
    };
}

module.exports = { REQUIRED_COLUMNS, missing, roleReport };
