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
