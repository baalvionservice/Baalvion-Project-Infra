-- A client is someone an agency invites to read the reports of chosen websites, and nothing more.
ALTER TABLE members DROP CONSTRAINT members_role_check;
ALTER TABLE members ADD CONSTRAINT members_role_check CHECK (role IN ('admin', 'member', 'viewer', 'client'));
ALTER TABLE invitations DROP CONSTRAINT invitations_role_check;
ALTER TABLE invitations ADD CONSTRAINT invitations_role_check CHECK (role IN ('admin', 'member', 'viewer', 'client'));
ALTER TABLE invitations ADD COLUMN site_ids uuid[] NOT NULL DEFAULT '{}';

CREATE TABLE member_sites (
    workspace_id  uuid NOT NULL DEFAULT nullif(current_setting('seo.workspace', true), '')::uuid REFERENCES workspaces (id) ON DELETE CASCADE,
    user_id       text NOT NULL,
    site_id       uuid NOT NULL REFERENCES sites (id) ON DELETE CASCADE,
    PRIMARY KEY (workspace_id, user_id, site_id)
);

DO $$
DECLARE
    tenant text := current_schema() || '_tenant';
    mine   text := $q$nullif(current_setting('seo.workspace', true), '')::uuid$q$;
BEGIN
    EXECUTE format('GRANT SELECT, INSERT, DELETE ON member_sites TO %I', tenant);
    ALTER TABLE member_sites ENABLE ROW LEVEL SECURITY;
    EXECUTE format('CREATE POLICY own ON member_sites TO %I USING (workspace_id = %s) WITH CHECK (workspace_id = %s)', tenant, mine, mine);
END $$;
