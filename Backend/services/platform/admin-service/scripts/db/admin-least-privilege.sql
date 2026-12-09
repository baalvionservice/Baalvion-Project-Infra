-- Grants a restricted runtime role exactly what admin-service uses. Run as a superuser,
-- AFTER the tables exist (scripts/provisionSchemas.js and scripts/migrateSupport.js).
-- Create the role first, giving it its password interactively so it is never written down here:
--     CREATE ROLE <role> LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
--     \password <role>
-- Then:
--     psql -X -U <superuser> -d <database> -v app_role=<role> < admin-least-privilege.sql
-- Re-runnable. All-or-nothing. It changes only the named role; no existing role is altered.
-- Plan and limits: docs/support/DATABASE_LEAST_PRIVILEGE.md
\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('lp.role', :'app_role', true) \g /dev/null

DO $$
DECLARE
    app text := current_setting('lp.role');
    r pg_roles%ROWTYPE;
    item record;
    seq record;
    cols text;
BEGIN
    SELECT * INTO r FROM pg_roles WHERE rolname = app;
    IF NOT FOUND THEN RAISE EXCEPTION 'role % does not exist; create it first', app; END IF;
    IF app = 'baalvion_app' THEN
        RAISE EXCEPTION 'use a new role: row-level security policies refuse the platform scope to baalvion_app';
    END IF;
    IF r.rolsuper OR r.rolbypassrls OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication THEN
        RAISE EXCEPTION 'role % has elevated attributes; it must have none', app;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_auth_members WHERE member = r.oid) THEN
        RAISE EXCEPTION 'role % is a member of other roles; it must stand alone', app;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_class WHERE relowner = r.oid) THEN
        RAISE EXCEPTION 'role % owns database objects; the runtime role must own nothing', app;
    END IF;

    EXECUTE format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), app);

    -- Start from nothing, so a re-run also removes anything granted by hand.
    FOR item IN SELECT nspname FROM pg_namespace WHERE nspname IN ('admin','auth','billing','staff','orders','commerce') LOOP
        EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM %I', item.nspname, app);
        EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA %I FROM %I', item.nspname, app);
        EXECUTE format('REVOKE ALL ON SCHEMA %I FROM %I', item.nspname, app);
    END LOOP;

    FOR item IN SELECT * FROM (VALUES
        -- auth: owned by auth-service. No password hashes, MFA secrets or token hashes; no writing platform_role.
        ('auth.organizations',           'SELECT, INSERT, UPDATE, DELETE', true),
        ('auth.team_members',            'SELECT, INSERT, UPDATE',         true),
        ('auth.business_grants',         'SELECT, INSERT, UPDATE',         true),
        ('auth.audit_logs',              'SELECT, INSERT',                 true),
        ('auth.auth_audit_log',          'SELECT',                         true),
        -- admin: this service's own schema
        ('admin.feature_flags',          'SELECT, INSERT, UPDATE, DELETE', true),
        ('admin.analytics_cache',        'SELECT, INSERT, UPDATE',         true),
        ('admin.ai_agents',              'SELECT, INSERT, UPDATE',         true),
        ('admin.ai_prompts',             'SELECT, INSERT, UPDATE, DELETE', true),
        ('admin.ai_inference_jobs',      'SELECT, INSERT, UPDATE',         true),
        ('admin.ai_model_overrides',     'SELECT, INSERT, UPDATE',         true),
        ('admin.dev_webhooks',           'SELECT, INSERT, UPDATE, DELETE', true),
        ('admin.dev_webhook_deliveries', 'SELECT, INSERT, UPDATE',         true),
        ('admin.dev_sandboxes',          'SELECT, INSERT, UPDATE, DELETE', true),
        ('admin.payment_records',        'SELECT, INSERT, UPDATE, DELETE', true),
        ('admin.payment_stream_offsets', 'SELECT, INSERT, UPDATE',         true),
        ('admin.parties',                'SELECT, INSERT, UPDATE',         true),
        ('admin.party_keys',             'SELECT, INSERT, UPDATE',         true),
        ('admin.party_review_queue',     'SELECT, INSERT, UPDATE',         true),
        ('admin.site_visitors',          'SELECT, INSERT, UPDATE',         true),
        ('admin.probe_state',            'SELECT, INSERT, UPDATE',         true),
        ('admin.probe_results',          'SELECT, INSERT, DELETE',         true),
        ('admin.status_incidents',       'SELECT, INSERT, UPDATE',         true),
        ('admin.support_tickets',        'SELECT, INSERT, UPDATE',         true),
        ('admin.support_messages',       'SELECT, INSERT, UPDATE',         true),
        ('admin.support_macros',         'SELECT, INSERT, UPDATE, DELETE', true),
        ('admin.support_agents',         'SELECT, INSERT, UPDATE',         true),
        ('admin.support_agent_sites',    'SELECT, INSERT, UPDATE, DELETE', true),
        ('admin.support_site_settings',  'SELECT, INSERT, UPDATE',         true),
        ('admin.support_activity',       'SELECT, INSERT',                 true),  -- history: append only
        ('admin.support_feedback',       'SELECT, INSERT, UPDATE',         true),
        ('admin.support_inbound_emails', 'SELECT, INSERT, UPDATE',         true),
        -- other contexts: present only on some installations
        ('billing.transactions',         'SELECT, UPDATE',                 false),
        ('billing.subscriptions',        'SELECT, UPDATE',                 false),
        ('billing.invoices',             'SELECT',                         false),
        ('billing.refunds',              'SELECT, INSERT',                 false),
        ('billing.webhook_logs',         'SELECT, UPDATE',                 false),
        ('staff.departments',            'SELECT, INSERT, UPDATE, DELETE', false),
        ('staff.teams',                  'SELECT, INSERT, UPDATE',         false),
        ('staff.employees',              'SELECT, INSERT, UPDATE',         false),
        ('staff.invitations',            'SELECT, INSERT, UPDATE',         false),
        ('staff.onboarding_steps',       'SELECT, INSERT, UPDATE',         false),
        ('orders.orders_orders',         'SELECT',                         false),
        ('commerce.orders',              'SELECT',                         false)
    ) AS g(tbl, privs, required) LOOP
        IF to_regclass(item.tbl) IS NULL THEN
            IF item.required THEN RAISE EXCEPTION 'table % is missing; provision and migrate first', item.tbl; END IF;
            RAISE NOTICE 'skipped (not on this database): %', item.tbl;
            CONTINUE;
        END IF;
        EXECUTE format('GRANT USAGE ON SCHEMA %I TO %I', split_part(item.tbl, '.', 1), app);
        EXECUTE format('GRANT %s ON %s TO %I', item.privs, item.tbl, app);
        IF item.privs LIKE '%INSERT%' THEN  -- sequences behind this table's serial / identity columns
            FOR seq IN SELECT s.oid::regclass::text AS name FROM pg_depend d JOIN pg_class s ON s.oid = d.objid AND s.relkind = 'S'
                        WHERE d.refobjid = to_regclass(item.tbl) AND d.deptype IN ('a', 'i') LOOP
                EXECUTE format('GRANT USAGE ON SEQUENCE %s TO %I', seq.name, app);
            END LOOP;
        END IF;
    END LOOP;
    EXECUTE format('GRANT USAGE ON SEQUENCE admin.support_ticket_seq TO %I', app);

    -- Column-level access to the three tables that hold credentials.
    FOR item IN SELECT * FROM (VALUES
        ('users',          ARRAY['password_hash','mfa_secret','mfa_pending_secret','recovery_codes'], 'full_name, avatar_url, status, updated_at'),
        ('sessions',       ARRAY['csrf_token'], 'revoked_at'),
        ('refresh_tokens', ARRAY['token_hash'], 'revoked_at')
    ) AS c(tbl, hidden, writable) LOOP
        SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position) INTO cols
          FROM information_schema.columns
         WHERE table_schema = 'auth' AND table_name = item.tbl AND column_name <> ALL (item.hidden);
        IF cols IS NULL THEN RAISE EXCEPTION 'table auth.% is missing', item.tbl; END IF;
        EXECUTE format('GRANT USAGE ON SCHEMA auth TO %I', app);
        EXECUTE format('GRANT SELECT (%s) ON auth.%I TO %I', cols, item.tbl, app);
        EXECUTE format('GRANT UPDATE (%s) ON auth.%I TO %I', item.writable, item.tbl, app);
    END LOOP;

    -- admin-service is the platform-wide console: it reads across organisations on purpose. The
    -- existing policies allow that scope to any role except baalvion_app when it is declared.
    EXECUTE format('ALTER ROLE %I IN DATABASE %I SET app.tenant_bypass = %L', app, current_database(), 'on');
    RAISE NOTICE 'granted admin-service runtime privileges to %', app;
END $$;
COMMIT;
