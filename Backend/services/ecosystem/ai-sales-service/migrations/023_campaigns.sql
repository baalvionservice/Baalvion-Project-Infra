-- A chosen list of people the assistant rings, several at a time. Every contact rule is
-- still checked for each person at the moment of dialling.
CREATE TABLE campaigns (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID NOT NULL REFERENCES workspaces(id),
  name        TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  agent_id    UUID NOT NULL,
  status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','running','paused','finished','stopped')),
  lines       INTEGER NOT NULL CHECK (lines BETWEEN 1 AND 100),
  -- A campaign fed by a lead source takes each new enquiry as it arrives, and so never finishes by itself.
  source_id   UUID,
  note        TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 300),
  created_by  TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at  TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, agent_id) REFERENCES agents(tenant_id, id),
  FOREIGN KEY (tenant_id, source_id) REFERENCES lead_connections(tenant_id, id)
);
CREATE INDEX idx_campaigns_running ON campaigns(status) WHERE status = 'running';

CREATE TABLE campaign_members (
  tenant_id   UUID NOT NULL,
  campaign_id UUID NOT NULL,
  lead_id     UUID NOT NULL,
  -- done: rung and finished with. blocked: a rule stops it. A person who was never rung stays waiting.
  state       TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting','calling','done','blocked')),
  note        TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 300),
  attempts    INTEGER NOT NULL DEFAULT 0,
  call_id     UUID,
  check_after TIMESTAMPTZ,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, campaign_id, lead_id),
  FOREIGN KEY (tenant_id, campaign_id) REFERENCES campaigns(tenant_id, id),
  FOREIGN KEY (tenant_id, lead_id) REFERENCES leads(tenant_id, id),
  FOREIGN KEY (tenant_id, call_id) REFERENCES calls(tenant_id, id)
);
CREATE INDEX idx_members_state ON campaign_members(tenant_id, campaign_id, state, check_after);

ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaigns FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON campaigns
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
CREATE POLICY dialler_reads ON campaigns FOR SELECT
  USING (current_setting('app.dialler', true) = 'on');

ALTER TABLE campaign_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_members FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON campaign_members
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
