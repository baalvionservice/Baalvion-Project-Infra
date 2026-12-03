-- admin-service :: support desk, multi-brand (extends 003_support.sql)
--
-- One desk for every Baalvion site. A ticket carries the `site_id` of the property it came
-- from (an id in @baalvion/sites — never a free-text domain), and every staff read is filtered
-- by the sites that staff member has been granted. Nothing here is brand-specific: onboarding
-- a new site is a registry entry plus one row in admin.support_site_settings.
--
-- Additive and idempotent. Existing tickets keep working: their site_id stays NULL and is
-- visible only to staff granted "all sites" (fail closed — never to a brand-scoped agent).
--
-- NOT applied automatically by the service. Applied only by the explicit, operator-run command
--   pnpm --filter admin-service migrate:support
-- (scripts/migrateSupport.js; runbook docs/support/MIGRATION_RUNBOOK.md). Undo: 010_support_multibrand.down.sql.

CREATE SCHEMA IF NOT EXISTS admin;

-- ── User ids are TEXT ───────────────────────────────────────────────────────
-- auth.users.id is BIGINT (auth-service migration 001) and tokens carry it as a string. The 003
-- columns were UUID, which refuses every real account. TEXT holds either form, and the old values
-- convert without loss. These columns are soft references (no foreign key into auth).
DO $$
DECLARE c record;
BEGIN
    FOR c IN SELECT table_name, column_name FROM information_schema.columns
              WHERE table_schema = 'admin' AND data_type = 'uuid'
                AND (table_name, column_name) IN (('support_tickets', 'requester_user_id'), ('support_tickets', 'assignee_id'), ('support_messages', 'author_id')) LOOP
        EXECUTE format('ALTER TABLE admin.%I ALTER COLUMN %I TYPE TEXT', c.table_name, c.column_name);
    END LOOP;
END $$;

-- Human-readable ticket numbers (BV-000001). A sequence, not MAX()+1, so concurrent
-- intake cannot collide.
CREATE SEQUENCE IF NOT EXISTS admin.support_ticket_seq START 1;

-- ── Tickets: brand, escalation, customer access ──────────────────────────────
ALTER TABLE admin.support_tickets
    ADD COLUMN IF NOT EXISTS site_id               TEXT,
    ADD COLUMN IF NOT EXISTS source_host           TEXT,
    ADD COLUMN IF NOT EXISTS requester_email_norm  TEXT,
    ADD COLUMN IF NOT EXISTS escalation_level      SMALLINT    NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS escalated_to_role     TEXT,
    ADD COLUMN IF NOT EXISTS escalated_at          TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS closed_at             TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS last_customer_message_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS anonymized_at         TIMESTAMPTZ,
    -- Customer access links are bound to this number; bumping it revokes every link issued so far.
    ADD COLUMN IF NOT EXISTS access_epoch          INTEGER     NOT NULL DEFAULT 0;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'support_tickets_escalation_level_chk') THEN
        ALTER TABLE admin.support_tickets
            ADD CONSTRAINT support_tickets_escalation_level_chk CHECK (escalation_level BETWEEN 0 AND 3);
    END IF;
END $$;

-- Migration 006 may already have FORCED row-level security on this table: without the desk's
-- scope the UPDATE would silently match no rows. One DO block, so the transaction-local scope
-- covers the statement however this file is run.
DO $$ BEGIN
    PERFORM set_config('app.tenant_bypass', 'on', true);
    UPDATE admin.support_tickets
       SET requester_email_norm = lower(btrim(requester_email))
     WHERE requester_email_norm IS NULL;
    PERFORM set_config('app.tenant_bypass', '', true);
END $$;

CREATE INDEX IF NOT EXISTS idx_support_tickets_site_status
    ON admin.support_tickets (site_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_site_requester
    ON admin.support_tickets (site_id, requester_email_norm);
CREATE INDEX IF NOT EXISTS idx_support_tickets_requester_norm
    ON admin.support_tickets (requester_email_norm);
CREATE INDEX IF NOT EXISTS idx_support_tickets_escalated
    ON admin.support_tickets (escalation_level) WHERE escalation_level > 0;

-- ── Messages: email threading ────────────────────────────────────────────────
ALTER TABLE admin.support_messages
    ADD COLUMN IF NOT EXISTS channel          TEXT  NOT NULL DEFAULT 'web',
    ADD COLUMN IF NOT EXISTS email_message_id TEXT,
    ADD COLUMN IF NOT EXISTS meta             JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS uq_support_messages_email_message_id
    ON admin.support_messages (email_message_id) WHERE email_message_id IS NOT NULL;

-- ── Macros: optional brand scope (NULL = usable by every brand) ───────────────
ALTER TABLE admin.support_macros ADD COLUMN IF NOT EXISTS site_id TEXT;
CREATE INDEX IF NOT EXISTS idx_support_macros_site ON admin.support_macros (site_id);

-- ── Support staff: who may work the desk, and for which brands ──────────────
-- Authorization for the desk lives here, NOT in the JWT, so granting or removing support
-- access never touches the shared auth issuer. Identity (login, MFA, sessions) is still
-- 100% auth-service; this table only says what that identity may do on the desk.
CREATE TABLE IF NOT EXISTS admin.support_agents (
    user_id        TEXT         PRIMARY KEY,
    email          TEXT         NOT NULL,
    display_name   TEXT         NOT NULL DEFAULT '',
    role           TEXT         NOT NULL
        CHECK (role IN ('support_readonly', 'support_agent', 'support_lead', 'support_manager')),
    all_sites      BOOLEAN      NOT NULL DEFAULT FALSE,
    status         TEXT         NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
    created_by     TEXT,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- A non-all-sites agent with zero rows here can see nothing (fail closed).
CREATE TABLE IF NOT EXISTS admin.support_agent_sites (
    user_id  TEXT NOT NULL REFERENCES admin.support_agents(user_id) ON DELETE CASCADE,
    site_id  TEXT NOT NULL,
    PRIMARY KEY (user_id, site_id)
);

-- ── Per-site desk settings ───────────────────────────────────────────────────
-- A site takes tickets only once a row here says enabled. `support_email` is the address
-- customers write to for that brand; it is set by the owner, never defaulted or invented.
CREATE TABLE IF NOT EXISTS admin.support_site_settings (
    site_id        TEXT         PRIMARY KEY,
    enabled        BOOLEAN      NOT NULL DEFAULT FALSE,
    support_email  TEXT,
    sla_hours      JSONB,
    auto_ack       BOOLEAN      NOT NULL DEFAULT TRUE,
    updated_by     TEXT,
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_support_site_settings_email
    ON admin.support_site_settings (lower(support_email)) WHERE support_email IS NOT NULL;

-- ── Activity history (append-only evidence trail) ───────────────────────────
-- Every state change AND every staff view of a ticket. Rows hold ids and field names, never
-- message bodies or customer contact details, so erasing a customer does not require editing
-- history. No FK to tickets on purpose: history outlives the ticket.
CREATE TABLE IF NOT EXISTS admin.support_activity (
    id           BIGSERIAL    PRIMARY KEY,
    ticket_id    UUID,
    site_id      TEXT,
    actor_type   TEXT         NOT NULL CHECK (actor_type IN ('staff', 'customer', 'system', 'email')),
    actor_id     TEXT,
    actor_label  TEXT,
    action       TEXT         NOT NULL,
    details      JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_support_activity_ticket ON admin.support_activity (ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_support_activity_site   ON admin.support_activity (site_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_activity_actor  ON admin.support_activity (actor_id, created_at DESC);

CREATE OR REPLACE FUNCTION admin.support_activity_immutable() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'admin.support_activity is append-only (% blocked)', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS support_activity_no_change ON admin.support_activity;
CREATE TRIGGER support_activity_no_change
    BEFORE UPDATE OR DELETE ON admin.support_activity
    FOR EACH ROW EXECUTE FUNCTION admin.support_activity_immutable();
-- Row triggers do not fire on TRUNCATE, so block it separately.
DROP TRIGGER IF EXISTS support_activity_no_truncate ON admin.support_activity;
CREATE TRIGGER support_activity_no_truncate
    BEFORE TRUNCATE ON admin.support_activity
    FOR EACH STATEMENT EXECUTE FUNCTION admin.support_activity_immutable();

-- ── Customer feedback (CSAT) ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS admin.support_feedback (
    ticket_id   UUID         PRIMARY KEY REFERENCES admin.support_tickets(id),
    site_id     TEXT,
    rating      SMALLINT     NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment     TEXT         NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_support_feedback_site ON admin.support_feedback (site_id, created_at DESC);

-- ── Inbound email ledger (dedupe + audit of what arrived and where it went) ─
CREATE TABLE IF NOT EXISTS admin.support_inbound_emails (
    message_id   TEXT         PRIMARY KEY,
    received_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    from_email   TEXT,
    to_emails    TEXT[],
    subject      TEXT,
    status       TEXT         NOT NULL
        CHECK (status IN ('ticket_created', 'linked', 'ignored', 'unrouted', 'rejected')),
    reason       TEXT,
    ticket_id    UUID,
    site_id      TEXT
);
CREATE INDEX IF NOT EXISTS idx_support_inbound_status ON admin.support_inbound_emails (status, received_at DESC);
