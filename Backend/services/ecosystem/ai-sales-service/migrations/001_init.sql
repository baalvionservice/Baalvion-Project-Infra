-- AI Sales — lead intake and consent.
--
-- A "workspace" is one customer of the platform (for example one property developer).
-- Every table holding that customer's data carries tenant_id = workspaces.id and is
-- protected by row-level security. The service also filters by tenant_id in every query,
-- because RLS is ignored when the database role is a superuser.
--
-- Identity is not owned here: user_id is the `sub` claim of the auth-service token.

CREATE TABLE workspaces (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                 TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  default_calling_code TEXT NOT NULL DEFAULT '91' CHECK (default_calling_code ~ '^[1-9][0-9]{0,2}$'),
  -- A demo workspace holds invented contacts. Outreach code must never contact them.
  is_demo              BOOLEAN NOT NULL DEFAULT FALSE,
  created_by           TEXT NOT NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE workspace_members (
  tenant_id  UUID NOT NULL REFERENCES workspaces(id),
  user_id    TEXT NOT NULL,
  role       TEXT NOT NULL CHECK (role IN ('owner','manager','sales')),
  added_by   TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, user_id)
);
CREATE INDEX idx_members_user ON workspace_members(user_id);

CREATE TABLE projects (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  UUID NOT NULL REFERENCES workspaces(id),
  name       TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 160),
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);
CREATE UNIQUE INDEX uq_projects_name ON projects(tenant_id, lower(name));

CREATE TABLE leads (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             UUID NOT NULL REFERENCES workspaces(id),
  full_name             TEXT,
  phone_e164            TEXT CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  email                 TEXT CHECK (email = lower(email)),
  source                TEXT,
  notes                 TEXT,
  status                TEXT NOT NULL DEFAULT 'new',
  -- Shares an email with another lead but has a different phone number. A person decides.
  possible_duplicate_of UUID,
  created_by            TEXT NOT NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CHECK (phone_e164 IS NOT NULL OR email IS NOT NULL),
  FOREIGN KEY (tenant_id, possible_duplicate_of) REFERENCES leads(tenant_id, id)
);
CREATE UNIQUE INDEX uq_leads_phone ON leads(tenant_id, phone_e164) WHERE phone_e164 IS NOT NULL;
CREATE INDEX idx_leads_email ON leads(tenant_id, email) WHERE email IS NOT NULL;
CREATE INDEX idx_leads_created ON leads(tenant_id, created_at DESC);

CREATE TABLE lead_projects (
  tenant_id  UUID NOT NULL,
  lead_id    UUID NOT NULL,
  project_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, lead_id, project_id),
  FOREIGN KEY (tenant_id, lead_id) REFERENCES leads(tenant_id, id),
  FOREIGN KEY (tenant_id, project_id) REFERENCES projects(tenant_id, id)
);

CREATE TABLE consent_records (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id   UUID NOT NULL,
  lead_id     UUID NOT NULL,
  channel     TEXT NOT NULL CHECK (channel IN ('voice','whatsapp','email','sms')),
  action      TEXT NOT NULL CHECK (action IN ('granted','withdrawn')),
  source      TEXT NOT NULL CHECK (char_length(source) BETWEEN 2 AND 200),
  evidence    TEXT,
  captured_at TIMESTAMPTZ NOT NULL,
  recorded_by TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, lead_id) REFERENCES leads(tenant_id, id)
);
CREATE INDEX idx_consent_lead ON consent_records(tenant_id, lead_id, channel, captured_at DESC);
CREATE UNIQUE INDEX uq_consent_fact ON consent_records(tenant_id, lead_id, channel, action, captured_at, source);

CREATE TABLE imports (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID NOT NULL REFERENCES workspaces(id),
  filename    TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  project_id  UUID,
  summary     JSONB NOT NULL,
  created_by  TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, fingerprint),
  FOREIGN KEY (tenant_id, project_id) REFERENCES projects(tenant_id, id)
);

-- The uploaded row itself is not kept: it would be a second copy of personal data.
CREATE TABLE import_rows (
  tenant_id  UUID NOT NULL,
  import_id  UUID NOT NULL,
  row_number INTEGER NOT NULL,
  outcome    TEXT NOT NULL CHECK (outcome IN ('created','merged','rejected')),
  lead_id    UUID,
  errors     TEXT[] NOT NULL DEFAULT '{}',
  warnings   TEXT[] NOT NULL DEFAULT '{}',
  PRIMARY KEY (tenant_id, import_id, row_number),
  FOREIGN KEY (tenant_id, import_id) REFERENCES imports(tenant_id, id),
  FOREIGN KEY (tenant_id, lead_id) REFERENCES leads(tenant_id, id)
);

CREATE TABLE audit_events (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id   UUID NOT NULL REFERENCES workspaces(id),
  actor_id    TEXT NOT NULL,
  action      TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id   TEXT NOT NULL,
  detail      JSONB NOT NULL DEFAULT '{}',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_tenant ON audit_events(tenant_id, created_at DESC);

-- Consent history and the audit trail are evidence: rows are added, never changed.
CREATE FUNCTION reject_mutation() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END; $$;
CREATE TRIGGER consent_append_only BEFORE UPDATE OR DELETE ON consent_records
  FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER audit_append_only BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION reject_mutation();

-- Row-level security: no tenant set means no rows.
ALTER TABLE workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_members FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON workspace_members
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON projects
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON leads
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE lead_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_projects FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON lead_projects
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE consent_records FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON consent_records
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE imports FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON imports
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE import_rows ENABLE ROW LEVEL SECURITY;
ALTER TABLE import_rows FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON import_rows
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON audit_events
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

-- A signed-in person may list their own memberships before choosing a workspace.
CREATE POLICY member_reads_own ON workspace_members FOR SELECT
  USING (user_id = current_setting('app.current_user', true));
