-- Paid plans. Money is taken by the central payment service; this records what was asked for and
-- what that service confirmed.
ALTER TABLE workspaces ADD COLUMN plan text NOT NULL DEFAULT 'free';
ALTER TABLE workspaces ADD COLUMN plan_until timestamptz;

CREATE TABLE billing_orders (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id     uuid NOT NULL REFERENCES workspaces (id) ON DELETE RESTRICT,
    plan             text NOT NULL,
    period           text NOT NULL CHECK (period IN ('month', 'year')),
    usd_cents        bigint NOT NULL CHECK (usd_cents > 0),
    -- What the provider is asked to take, in the smallest unit of that currency.
    charge_minor     bigint NOT NULL CHECK (charge_minor > 0),
    charge_currency  text NOT NULL,
    provider         text NOT NULL,
    provider_ref     text,
    status           text NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'failed')),
    note             text,
    created_by       text NOT NULL,
    created_at       timestamptz NOT NULL DEFAULT now(),
    paid_at          timestamptz,
    access_until     timestamptz
);
CREATE INDEX billing_orders_list ON billing_orders (workspace_id, created_at DESC);

DO $$
DECLARE
    tenant text := current_schema() || '_tenant';
    mine   text := $q$nullif(current_setting('seo.workspace', true), '')::uuid$q$;
BEGIN
    -- Read only: a customer can never mark an order paid.
    EXECUTE format('GRANT SELECT ON billing_orders TO %I', tenant);
    ALTER TABLE billing_orders ENABLE ROW LEVEL SECURITY;
    EXECUTE format('CREATE POLICY own ON billing_orders TO %I USING (workspace_id = %s)', tenant, mine);
END $$;
