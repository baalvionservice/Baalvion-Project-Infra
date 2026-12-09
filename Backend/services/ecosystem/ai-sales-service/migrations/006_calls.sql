-- One row per phone call: dialled by a person from the call desk, or placed through a voice
-- provider. Audio is not stored; keeping recordings needs consent and retention rules first.

CREATE TABLE calls (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        UUID NOT NULL REFERENCES workspaces(id),
  lead_id          UUID,
  attempt_id       UUID,
  -- The exact published wording a voice agent ran with.
  agent_id         UUID,
  agent_version    INTEGER,
  direction        TEXT NOT NULL CHECK (direction IN ('outbound','inbound')),
  source           TEXT NOT NULL CHECK (source IN ('manual','provider')),
  provider         TEXT,
  provider_call_id TEXT,
  phone_e164       TEXT,
  status           TEXT NOT NULL CHECK (status IN (
                     'queued','ringing','in_progress','completed','no_answer','busy','failed','cancelled')),
  outcome          TEXT,
  note             TEXT,
  handled_by       TEXT NOT NULL,
  started_at       TIMESTAMPTZ NOT NULL,
  answered_at      TIMESTAMPTZ,
  ended_at         TIMESTAMPTZ,
  -- Left empty when nobody measured it.
  duration_seconds INTEGER CHECK (duration_seconds >= 0),
  failure_reason   TEXT,
  transcript       JSONB,
  summary          TEXT,
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, lead_id) REFERENCES leads(tenant_id, id),
  FOREIGN KEY (tenant_id, agent_id, agent_version) REFERENCES agent_versions(tenant_id, agent_id, version),
  CHECK ((agent_id IS NULL) = (agent_version IS NULL)),
  CHECK (source = 'manual' OR (provider IS NOT NULL AND agent_id IS NOT NULL))
);
CREATE UNIQUE INDEX uq_call_attempt ON calls(tenant_id, attempt_id) WHERE attempt_id IS NOT NULL;
CREATE UNIQUE INDEX uq_call_provider ON calls(provider, provider_call_id) WHERE provider_call_id IS NOT NULL;
CREATE INDEX idx_calls_recent ON calls(tenant_id, started_at DESC);

-- What a provider reported, once each, so a repeated callback changes nothing.
CREATE TABLE call_events (
  tenant_id   UUID NOT NULL,
  call_id     UUID NOT NULL,
  event_id    TEXT NOT NULL,
  type        TEXT NOT NULL,
  happened_at TIMESTAMPTZ NOT NULL,
  applied     BOOLEAN NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, call_id, event_id),
  FOREIGN KEY (tenant_id, call_id) REFERENCES calls(tenant_id, id)
);
CREATE TRIGGER call_events_append_only BEFORE UPDATE OR DELETE ON call_events
  FOR EACH ROW EXECUTE FUNCTION reject_mutation();

ALTER TABLE calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE calls FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON calls
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE call_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE call_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON call_events
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
