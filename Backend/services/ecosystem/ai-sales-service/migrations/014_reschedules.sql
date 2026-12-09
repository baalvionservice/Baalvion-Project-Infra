-- Asking the assistant to ring people whose appointment the business can no longer keep.

ALTER TABLE calls ADD COLUMN appointment_id UUID;
ALTER TABLE calls ADD CONSTRAINT calls_appointment_fk FOREIGN KEY (tenant_id, appointment_id) REFERENCES appointments(tenant_id, id);

CREATE TABLE reschedules (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      UUID NOT NULL REFERENCES workspaces(id),
  appointment_id UUID NOT NULL,
  agent_id       UUID NOT NULL,
  -- settled: the appointment got a new time or was cancelled. gave_up: a person has to take over.
  status         TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','calling','settled','gave_up','stopped')),
  attempts       INTEGER NOT NULL DEFAULT 0,
  not_before     TIMESTAMPTZ NOT NULL,
  call_id        UUID,
  note           TEXT NOT NULL DEFAULT '',
  requested_by   TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, appointment_id) REFERENCES appointments(tenant_id, id),
  FOREIGN KEY (tenant_id, call_id) REFERENCES calls(tenant_id, id)
);
CREATE UNIQUE INDEX uq_reschedule_open ON reschedules(tenant_id, appointment_id) WHERE status IN ('waiting','calling');
CREATE INDEX idx_reschedule_due ON reschedules(not_before) WHERE status IN ('waiting','calling');

ALTER TABLE reschedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE reschedules FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON reschedules
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
-- The dialler has to learn which businesses have work waiting. It may only read that.
CREATE POLICY dialler_reads ON reschedules FOR SELECT
  USING (current_setting('app.dialler', true) = 'on');
