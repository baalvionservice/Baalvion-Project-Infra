-- Every customer is a workspace. Rows of one workspace are invisible to another because requests
-- run as a role that row-level security applies to, whatever the connecting user is.
CREATE TABLE workspaces (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name        text NOT NULL,
    internal    boolean NOT NULL DEFAULT false,
    max_sites   integer NOT NULL CHECK (max_sites >= 0),
    max_pages   integer NOT NULL CHECK (max_pages BETWEEN 1 AND 500),
    -- Daily paid requests. NULL means only the platform-wide ceiling applies.
    paid_daily  integer CHECK (paid_daily >= 0),
    ai_daily    integer CHECK (ai_daily >= 0),
    -- Audits a person may start per day. NULL means no limit.
    audits_daily integer CHECK (audits_daily >= 0),
    created_by  text,
    created_at  timestamptz NOT NULL DEFAULT now()
);
-- The company's own workspace. Platform staff belong to it, and everything so far moves into it.
CREATE UNIQUE INDEX workspaces_one_internal ON workspaces (internal) WHERE internal;
INSERT INTO workspaces (name, internal, max_sites, max_pages) VALUES ('Baalvion', true, 100, 500);

ALTER TABLE issues DROP CONSTRAINT issues_assignee_id_fkey;

ALTER TABLE members ADD COLUMN workspace_id uuid REFERENCES workspaces (id) ON DELETE CASCADE;
ALTER TABLE invitations ADD COLUMN workspace_id uuid REFERENCES workspaces (id) ON DELETE CASCADE;
ALTER TABLE sites ADD COLUMN workspace_id uuid REFERENCES workspaces (id) ON DELETE CASCADE;
UPDATE members SET workspace_id = (SELECT id FROM workspaces WHERE internal);
UPDATE invitations SET workspace_id = (SELECT id FROM workspaces WHERE internal);
UPDATE sites SET workspace_id = (SELECT id FROM workspaces WHERE internal);

ALTER TABLE members ALTER COLUMN workspace_id SET NOT NULL,
    ALTER COLUMN workspace_id SET DEFAULT nullif(current_setting('seo.workspace', true), '')::uuid,
    DROP CONSTRAINT members_pkey, ADD PRIMARY KEY (workspace_id, user_id);
CREATE INDEX members_user ON members (user_id);
ALTER TABLE invitations ALTER COLUMN workspace_id SET NOT NULL,
    ALTER COLUMN workspace_id SET DEFAULT nullif(current_setting('seo.workspace', true), '')::uuid;
ALTER TABLE sites ALTER COLUMN workspace_id SET NOT NULL,
    ALTER COLUMN workspace_id SET DEFAULT nullif(current_setting('seo.workspace', true), '')::uuid,
    DROP CONSTRAINT sites_url_key, ADD UNIQUE (workspace_id, url);

-- Proof that a customer controls the website. Existing sites are the company's own.
ALTER TABLE sites ADD COLUMN verify_token text NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', '');
ALTER TABLE sites ADD COLUMN verified_at timestamptz;
UPDATE sites SET verified_at = now();

CREATE TABLE workspace_usage (
    workspace_id  uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
    day           date NOT NULL DEFAULT current_date,
    provider      text NOT NULL,
    calls         integer NOT NULL DEFAULT 0,
    PRIMARY KEY (workspace_id, day, provider)
);

DO $$
DECLARE
    tenant text := current_schema() || '_tenant';
    mine   text := $q$nullif(current_setting('seo.workspace', true), '')::uuid$q$;
    t      text;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = tenant) THEN
        EXECUTE format('CREATE ROLE %I NOLOGIN', tenant);
    ELSIF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = tenant AND (rolsuper OR rolbypassrls)) THEN
        RAISE EXCEPTION 'role % would ignore row-level security', tenant;
    END IF;
    -- Already a member when an administrator pre-created the role and granted it to this login.
    IF NOT pg_has_role(current_user, tenant, 'MEMBER') THEN
        EXECUTE format('GRANT %I TO CURRENT_USER', tenant);
    END IF;
    EXECUTE format('GRANT USAGE ON SCHEMA %I TO %I', current_schema(), tenant);
    EXECUTE format('GRANT SELECT ON workspaces, workspace_usage TO %I', tenant);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON members, invitations, sites, audits, issues,
        issue_events, search_daily, traffic_daily, snapshots, keywords, keyword_ranks TO %I', tenant);
    EXECUTE format('GRANT USAGE ON SEQUENCE issue_events_id_seq TO %I', tenant);

    FOREACH t IN ARRAY ARRAY['workspaces', 'workspace_usage', 'members', 'invitations', 'sites', 'audits', 'issues',
        'issue_events', 'search_daily', 'traffic_daily', 'snapshots', 'keywords', 'keyword_ranks'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    END LOOP;
    EXECUTE format('CREATE POLICY own ON workspaces TO %I USING (id = %s)', tenant, mine);
    FOREACH t IN ARRAY ARRAY['workspace_usage', 'members', 'invitations', 'sites'] LOOP
        EXECUTE format('CREATE POLICY own ON %I TO %I USING (workspace_id = %s) WITH CHECK (workspace_id = %s)', t, tenant, mine, mine);
    END LOOP;
    -- The rest belong to a site, and the site policy applies inside these lookups too.
    FOREACH t IN ARRAY ARRAY['audits', 'issues', 'search_daily', 'traffic_daily', 'snapshots', 'keywords', 'keyword_ranks'] LOOP
        EXECUTE format('CREATE POLICY own ON %I TO %I USING (EXISTS (SELECT 1 FROM sites s WHERE s.id = %I.site_id))
            WITH CHECK (EXISTS (SELECT 1 FROM sites s WHERE s.id = %I.site_id))', t, tenant, t, t);
    END LOOP;
    EXECUTE format('CREATE POLICY own ON issue_events TO %I USING (EXISTS (SELECT 1 FROM issues i WHERE i.id = issue_events.issue_id))
        WITH CHECK (EXISTS (SELECT 1 FROM issues i WHERE i.id = issue_events.issue_id))', tenant);
END $$;
