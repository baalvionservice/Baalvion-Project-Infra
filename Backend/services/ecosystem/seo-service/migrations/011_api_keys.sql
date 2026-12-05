-- Keys that let a customer's own software read their results. Only a hash is kept.
CREATE TABLE api_keys (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id  uuid NOT NULL DEFAULT nullif(current_setting('seo.workspace', true), '')::uuid
                  REFERENCES workspaces (id) ON DELETE CASCADE,
    name          text NOT NULL,
    starts        text NOT NULL,
    key_hash      text NOT NULL UNIQUE,
    created_by    text NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    last_used_at  timestamptz,
    revoked_at    timestamptz
);

DO $$
DECLARE
    tenant text := current_schema() || '_tenant';
    mine   text := $q$nullif(current_setting('seo.workspace', true), '')::uuid$q$;
BEGIN
    EXECUTE format('GRANT SELECT, INSERT ON api_keys TO %I', tenant);
    -- A key can be switched off, never changed or switched back on to another value.
    EXECUTE format('GRANT UPDATE (revoked_at) ON api_keys TO %I', tenant);
    ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
    EXECUTE format('CREATE POLICY own ON api_keys TO %I USING (workspace_id = %s) WITH CHECK (workspace_id = %s)', tenant, mine, mine);
END $$;
