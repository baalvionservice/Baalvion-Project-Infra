-- The free check anyone can run, and the enquiries it brings a business that puts it on its own site.
CREATE TABLE public_checks (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    url           text NOT NULL,
    score         integer NOT NULL CHECK (score BETWEEN 0 AND 100),
    result        jsonb NOT NULL,
    -- A keyed hash of the visitor's address, kept only to enforce the daily limit.
    visitor       text NOT NULL,
    workspace_id  uuid REFERENCES workspaces (id) ON DELETE SET NULL,
    created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX public_checks_url ON public_checks (url, created_at DESC);
CREATE INDEX public_checks_visitor ON public_checks (visitor, created_at);

ALTER TABLE workspaces ADD COLUMN widget_key uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE;
ALTER TABLE workspaces ADD COLUMN brand_name text;
ALTER TABLE workspaces ADD COLUMN brand_color text CHECK (brand_color ~ '^#[0-9a-f]{6}$');
-- Enquiries accepted in a month. NULL means no limit.
ALTER TABLE workspaces ADD COLUMN leads_monthly integer CHECK (leads_monthly >= 0);

CREATE TABLE leads (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id  uuid NOT NULL DEFAULT nullif(current_setting('seo.workspace', true), '')::uuid
                  REFERENCES workspaces (id) ON DELETE CASCADE,
    email         text NOT NULL,
    url           text NOT NULL,
    score         integer NOT NULL,
    check_id      uuid REFERENCES public_checks (id) ON DELETE SET NULL,
    consented_at  timestamptz NOT NULL DEFAULT now(),
    created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX leads_list ON leads (workspace_id, created_at DESC);

DO $$
DECLARE
    tenant text := current_schema() || '_tenant';
    mine   text := $q$nullif(current_setting('seo.workspace', true), '')::uuid$q$;
BEGIN
    -- public_checks gets no grant: customers reach their enquiries, never other visitors' checks.
    EXECUTE format('GRANT SELECT, DELETE ON leads TO %I', tenant);
    -- Only the look of the form. Plan limits stay out of a customer's reach.
    EXECUTE format('GRANT UPDATE (brand_name, brand_color) ON workspaces TO %I', tenant);
    ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
    EXECUTE format('CREATE POLICY own ON leads TO %I USING (workspace_id = %s)', tenant, mine);
END $$;
