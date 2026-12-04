-- Connecting phone audio to calls, and the numbers that agents answer.

-- An audio stream arrives knowing only the provider's call reference. This lets exactly that
-- row be found before its workspace is known, and nothing else.
CREATE POLICY provider_lookup ON calls FOR SELECT
  USING (provider_call_id = current_setting('app.provider_call', true));

-- Which agent answers which phone number. Platform data: numbers are rented by Baalvion.
CREATE TABLE inbound_lines (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_e164 TEXT NOT NULL CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  tenant_id  UUID NOT NULL REFERENCES workspaces(id),
  agent_id   UUID NOT NULL,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  removed_by TEXT,
  removed_at TIMESTAMPTZ,
  FOREIGN KEY (tenant_id, agent_id) REFERENCES agents(tenant_id, id)
);
CREATE UNIQUE INDEX uq_inbound_line ON inbound_lines(phone_e164) WHERE removed_at IS NULL;
