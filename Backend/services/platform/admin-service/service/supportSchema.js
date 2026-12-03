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

/**
 * @param {(sql: string, params?: any[]) => Promise<any[]>} query  runs a read-only SELECT, returns rows
 * @returns {Promise<string[]>} human-readable list of what is missing (empty = ready)
 */
async function missing(query) {
    const tables = Object.keys(REQUIRED_COLUMNS);
    const cols = await query(
        `SELECT table_name, column_name FROM information_schema.columns
          WHERE table_schema = 'admin' AND table_name = ANY($1::text[])`, [tables]);
    const have = {};
    for (const r of cols) (have[r.table_name] = have[r.table_name] || new Set()).add(r.column_name);
    const out = [];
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

module.exports = { REQUIRED_COLUMNS, missing };
