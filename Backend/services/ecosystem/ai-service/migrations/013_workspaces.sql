-- Teams build on the organisation tables created at the start and never used.
-- Every person also has a "personal" workspace, so new things always belong to a workspace.
ALTER TABLE ai.organizations
    ADD COLUMN kind               text NOT NULL DEFAULT 'team' CHECK (kind IN ('personal', 'team')),
    ADD COLUMN timezone           text NOT NULL DEFAULT 'Asia/Kolkata',
    ADD COLUMN monthly_credit_cap integer CHECK (monthly_credit_cap >= 0),
    ADD COLUMN updated_at         timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN deleted_at         timestamptz;
CREATE UNIQUE INDEX organizations_one_personal ON ai.organizations (owner_id) WHERE kind = 'personal' AND deleted_at IS NULL;

ALTER TABLE ai.organization_members DROP CONSTRAINT organization_members_role_check;
UPDATE ai.organization_members SET role = 'editor' WHERE role = 'member';
ALTER TABLE ai.organization_members
    ADD CONSTRAINT organization_members_role_check CHECK (role IN ('owner', 'admin', 'editor', 'viewer')),
    -- Credits of the owner's balance this member may spend each calendar month. NULL = no limit.
    ADD COLUMN monthly_credit_limit integer DEFAULT 0 CHECK (monthly_credit_limit >= 0);
CREATE INDEX organization_members_user ON ai.organization_members (user_id);

CREATE TABLE ai.workspace_invites (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id      uuid NOT NULL REFERENCES ai.organizations(id),
    role                 text NOT NULL CHECK (role IN ('admin', 'editor', 'viewer')),
    label                text,
    token_hash           text NOT NULL UNIQUE,
    monthly_credit_limit integer NOT NULL DEFAULT 0 CHECK (monthly_credit_limit >= 0),
    created_by           uuid NOT NULL REFERENCES ai.users(id),
    created_at           timestamptz NOT NULL DEFAULT now(),
    expires_at           timestamptz NOT NULL,
    accepted_by          uuid REFERENCES ai.users(id),
    accepted_at          timestamptz,
    revoked_at           timestamptz
);
CREATE INDEX workspace_invites_org ON ai.workspace_invites (organization_id, created_at DESC);

ALTER TABLE ai.generation_jobs ADD COLUMN workspace_id uuid REFERENCES ai.organizations(id);
CREATE INDEX generation_jobs_workspace ON ai.generation_jobs (workspace_id, created_at DESC) WHERE workspace_id IS NOT NULL;
ALTER TABLE ai.uploads ADD COLUMN workspace_id uuid REFERENCES ai.organizations(id);
CREATE INDEX uploads_workspace ON ai.uploads (workspace_id, created_at DESC) WHERE workspace_id IS NOT NULL;
ALTER TABLE ai.projects ADD COLUMN workspace_id uuid REFERENCES ai.organizations(id);
ALTER TABLE ai.audit_logs ADD COLUMN workspace_id uuid;
CREATE INDEX audit_logs_workspace ON ai.audit_logs (workspace_id, id DESC) WHERE workspace_id IS NOT NULL;
