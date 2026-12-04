-- Charging for proxy bandwidth. Idempotent — safe to re-run.
-- Run with: psql $DATABASE_URL -v ON_ERROR_STOP=1 -f sql/005_prepaid_metering.sql
--
-- payg_usage_events: one row per usage report from the gateway. The primary key is the Redis
-- stream id, so a redelivered report is never charged twice.
-- payg_meter: the part of a paisa each organization has used but not yet been debited.

CREATE TABLE IF NOT EXISTS payg_usage_events (
    event_id        TEXT        NOT NULL PRIMARY KEY,
    org_id          UUID        NOT NULL,
    api_key_id      UUID,
    bytes_in        BIGINT      NOT NULL DEFAULT 0,
    bytes_out       BIGINT      NOT NULL DEFAULT 0,
    included_bytes  BIGINT      NOT NULL DEFAULT 0,
    wallet_bytes    BIGINT      NOT NULL DEFAULT 0,
    price_inr_per_gb NUMERIC    NOT NULL,
    provider        TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payg_usage_events_org_idx ON payg_usage_events (org_id, created_at);

CREATE TABLE IF NOT EXISTS payg_meter (
    org_id          UUID        NOT NULL PRIMARY KEY,
    unbilled_paise  NUMERIC     NOT NULL DEFAULT 0,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Fail-closed tenant isolation, same canonical policy as 002_rls_tenant_isolation.sql.

ALTER TABLE "public"."payg_usage_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."payg_usage_events" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation" ON "public"."payg_usage_events";
CREATE POLICY "tenant_isolation" ON "public"."payg_usage_events"
    USING ((current_setting('app.tenant_bypass', true) = 'on' AND current_user <> 'baalvion_app') OR (current_setting('app.current_tenant', true) IS NOT NULL AND current_setting('app.current_tenant', true) <> '' AND "org_id"::text = current_setting('app.current_tenant', true)))
    WITH CHECK ((current_setting('app.tenant_bypass', true) = 'on' AND current_user <> 'baalvion_app') OR (current_setting('app.current_tenant', true) IS NOT NULL AND current_setting('app.current_tenant', true) <> '' AND "org_id"::text = current_setting('app.current_tenant', true)));

ALTER TABLE "public"."payg_meter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."payg_meter" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation" ON "public"."payg_meter";
CREATE POLICY "tenant_isolation" ON "public"."payg_meter"
    USING ((current_setting('app.tenant_bypass', true) = 'on' AND current_user <> 'baalvion_app') OR (current_setting('app.current_tenant', true) IS NOT NULL AND current_setting('app.current_tenant', true) <> '' AND "org_id"::text = current_setting('app.current_tenant', true)))
    WITH CHECK ((current_setting('app.tenant_bypass', true) = 'on' AND current_user <> 'baalvion_app') OR (current_setting('app.current_tenant', true) IS NOT NULL AND current_setting('app.current_tenant', true) <> '' AND "org_id"::text = current_setting('app.current_tenant', true)));
