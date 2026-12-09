-- admin-service :: support desk, multi-brand — ROLLBACK of 010_support_multibrand.sql
--
-- DESTRUCTIVE. This permanently deletes everything the multi-brand desk stored: staff roster,
-- per-site settings, the activity history, customer feedback, the inbound-email ledger, and
-- the new ticket/message/macro columns (including which website each ticket belongs to).
-- Tickets and messages themselves (the 003 tables) are kept. Their user-id columns stay TEXT: they may
-- now hold integer account ids, which cannot be converted back to UUID.
--
-- Run it ONLY after a verified backup (docs/support/MIGRATION_RUNBOOK.md) and only through
--   node scripts/migrateSupport.js --rollback --confirm-database <name> --i-have-a-backup
-- Redeploy the previous code BEFORE running this, otherwise the old/new code would be pointed
-- at a schema it does not match. To keep the legal evidence trail, export
-- admin.support_activity first; the immutability trigger is dropped here on purpose.

DROP TRIGGER IF EXISTS support_activity_no_change ON admin.support_activity;
DROP TRIGGER IF EXISTS support_activity_no_truncate ON admin.support_activity;
DROP TABLE IF EXISTS admin.support_activity;
DROP FUNCTION IF EXISTS admin.support_activity_immutable();
DROP TABLE IF EXISTS admin.support_feedback;
DROP TABLE IF EXISTS admin.support_inbound_emails;
DROP TABLE IF EXISTS admin.support_agent_sites;
DROP TABLE IF EXISTS admin.support_agents;
DROP TABLE IF EXISTS admin.support_site_settings;

DROP INDEX IF EXISTS admin.idx_support_macros_site;
ALTER TABLE admin.support_macros DROP COLUMN IF EXISTS site_id;

DROP INDEX IF EXISTS admin.uq_support_messages_email_message_id;
ALTER TABLE admin.support_messages
    DROP COLUMN IF EXISTS channel,
    DROP COLUMN IF EXISTS email_message_id,
    DROP COLUMN IF EXISTS meta;

DROP INDEX IF EXISTS admin.idx_support_tickets_site_status;
DROP INDEX IF EXISTS admin.idx_support_tickets_site_requester;
DROP INDEX IF EXISTS admin.idx_support_tickets_requester_norm;
DROP INDEX IF EXISTS admin.idx_support_tickets_escalated;
ALTER TABLE admin.support_tickets DROP CONSTRAINT IF EXISTS support_tickets_escalation_level_chk;
ALTER TABLE admin.support_tickets
    DROP COLUMN IF EXISTS site_id,
    DROP COLUMN IF EXISTS source_host,
    DROP COLUMN IF EXISTS requester_email_norm,
    DROP COLUMN IF EXISTS escalation_level,
    DROP COLUMN IF EXISTS escalated_to_role,
    DROP COLUMN IF EXISTS escalated_at,
    DROP COLUMN IF EXISTS closed_at,
    DROP COLUMN IF EXISTS last_customer_message_at,
    DROP COLUMN IF EXISTS anonymized_at,
    DROP COLUMN IF EXISTS access_epoch;

DROP SEQUENCE IF EXISTS admin.support_ticket_seq;
