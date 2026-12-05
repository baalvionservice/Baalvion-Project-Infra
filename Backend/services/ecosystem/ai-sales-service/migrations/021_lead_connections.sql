-- Addresses a business gives to its website form, advertising tool or automation, so that
-- enquiries arrive as leads without anyone typing them in.
CREATE TABLE lead_connections (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    UUID NOT NULL REFERENCES workspaces(id),
  name         TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  project_id   UUID,
  -- Only a hash is kept. The address is shown once, when it is made.
  secret_hash  TEXT NOT NULL,
  -- The exact words a person agrees to, and the ways of contact those words cover.
  consent_text TEXT NOT NULL DEFAULT '' CHECK (char_length(consent_text) <= 500),
  channels     TEXT[] NOT NULL DEFAULT '{}' CHECK (channels <@ ARRAY['voice','whatsapp','email','sms']),
  active       BOOLEAN NOT NULL DEFAULT true,
  created_by   TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, project_id) REFERENCES projects(tenant_id, id)
);
CREATE UNIQUE INDEX uq_connection_name ON lead_connections(tenant_id, lower(name));

CREATE TABLE enquiries (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     UUID NOT NULL,
  connection_id UUID NOT NULL,
  -- The sender's own number for this enquiry, so that a repeat is not counted twice.
  external_id   TEXT CHECK (char_length(external_id) <= 200),
  lead_id       UUID,
  outcome       TEXT NOT NULL CHECK (outcome IN ('created','merged','rejected','test')),
  problem       TEXT NOT NULL DEFAULT '' CHECK (char_length(problem) <= 300),
  message       TEXT NOT NULL DEFAULT '' CHECK (char_length(message) <= 1000),
  received_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, connection_id) REFERENCES lead_connections(tenant_id, id),
  FOREIGN KEY (tenant_id, lead_id) REFERENCES leads(tenant_id, id)
);
CREATE UNIQUE INDEX uq_enquiry_external ON enquiries(tenant_id, connection_id, external_id) WHERE external_id IS NOT NULL;
CREATE INDEX idx_enquiries_recent ON enquiries(tenant_id, received_at DESC);

ALTER TABLE lead_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_connections FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON lead_connections
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE enquiries FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON enquiries
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
