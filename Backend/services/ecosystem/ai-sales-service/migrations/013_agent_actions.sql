-- What an assistant did during a call, and the messages it took for people.

-- Off until the business says its assistant may write into that calendar.
ALTER TABLE calendars ADD COLUMN agent_books BOOLEAN NOT NULL DEFAULT false;
-- Whether the person agreed to be rung if this appointment has to change. Null: nobody asked.
ALTER TABLE appointments ADD COLUMN may_call BOOLEAN;

CREATE TABLE agent_actions (
  tenant_id    UUID NOT NULL,
  call_id      UUID NOT NULL,
  -- The provider's reference, so that a repeated request does the thing once.
  tool_call_id TEXT NOT NULL,
  tool         TEXT NOT NULL,
  input        JSONB NOT NULL,
  ok           BOOLEAN NOT NULL,
  -- Exactly what the assistant was told back.
  outcome      TEXT NOT NULL,
  -- For the business's report: a line about what happened, or null when it only looked something up.
  summary      TEXT,
  unanswered   TEXT,
  happened_at  TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (tenant_id, call_id, tool_call_id),
  FOREIGN KEY (tenant_id, call_id) REFERENCES calls(tenant_id, id)
);
CREATE INDEX idx_agent_actions_time ON agent_actions(tenant_id, happened_at DESC);

CREATE TABLE call_messages (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID NOT NULL,
  call_id     UUID NOT NULL,
  person_name TEXT NOT NULL DEFAULT '' CHECK (char_length(person_name) <= 120),
  phone_e164  TEXT,
  body        TEXT NOT NULL CHECK (char_length(body) BETWEEN 2 AND 1000),
  urgent      BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL,
  done_at     TIMESTAMPTZ,
  done_by     TEXT,
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, call_id) REFERENCES calls(tenant_id, id)
);
CREATE INDEX idx_call_messages_open ON call_messages(tenant_id, urgent DESC, created_at DESC) WHERE done_at IS NULL;

ALTER TABLE agent_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_actions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON agent_actions
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE call_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE call_messages FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON call_messages
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
