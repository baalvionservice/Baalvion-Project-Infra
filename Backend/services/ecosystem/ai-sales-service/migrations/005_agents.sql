-- Voice agents a customer sets up: an editable draft, and the published copies that calls
-- will use. A published copy never changes, so any call can be traced to its exact wording.

CREATE TABLE agents (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          UUID NOT NULL REFERENCES workspaces(id),
  name               TEXT NOT NULL,
  template           TEXT NOT NULL,
  config             JSONB NOT NULL,
  -- Raised on every save, so one person cannot silently overwrite another.
  revision           INTEGER NOT NULL DEFAULT 1,
  published_version  INTEGER,
  published_revision INTEGER,
  archived_at        TIMESTAMPTZ,
  created_by         TEXT NOT NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by         TEXT NOT NULL,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);
CREATE UNIQUE INDEX idx_agent_name ON agents(tenant_id, lower(name)) WHERE archived_at IS NULL;

CREATE TABLE agent_versions (
  tenant_id    UUID NOT NULL REFERENCES workspaces(id),
  agent_id     UUID NOT NULL,
  version      INTEGER NOT NULL,
  name         TEXT NOT NULL,
  config       JSONB NOT NULL,
  -- The instructions exactly as composed at publication.
  brief        TEXT NOT NULL,
  published_by TEXT NOT NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, agent_id, version),
  FOREIGN KEY (tenant_id, agent_id) REFERENCES agents(tenant_id, id)
);

CREATE TRIGGER agent_versions_append_only BEFORE UPDATE OR DELETE ON agent_versions
  FOR EACH ROW EXECUTE FUNCTION reject_mutation();

ALTER TABLE agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE agents FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON agents
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE agent_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_versions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON agent_versions
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
