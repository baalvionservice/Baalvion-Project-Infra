-- A customer's own appointment book: who can be booked, when they work, and who is coming.

CREATE TABLE calendars (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    UUID NOT NULL REFERENCES workspaces(id),
  -- A doctor, a chair, a sales executive: whatever can only see one person at a time.
  name         TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  slot_minutes INTEGER NOT NULL CHECK (slot_minutes BETWEEN 5 AND 240),
  -- [{"day":1,"start":600,"end":780}]: weekday from Sunday=0, minutes after local midnight.
  hours        JSONB NOT NULL,
  created_by   TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  archived_at  TIMESTAMPTZ,
  UNIQUE (tenant_id, id)
);
CREATE UNIQUE INDEX uq_calendar_name ON calendars(tenant_id, lower(name)) WHERE archived_at IS NULL;

CREATE TABLE days_off (
  tenant_id   UUID NOT NULL,
  calendar_id UUID NOT NULL,
  day         DATE NOT NULL,
  reason      TEXT NOT NULL DEFAULT '',
  created_by  TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, calendar_id, day),
  FOREIGN KEY (tenant_id, calendar_id) REFERENCES calendars(tenant_id, id)
);

CREATE TABLE appointments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID NOT NULL REFERENCES workspaces(id),
  calendar_id UUID NOT NULL,
  lead_id     UUID,
  person_name TEXT NOT NULL CHECK (char_length(person_name) BETWEEN 2 AND 120),
  phone_e164  TEXT NOT NULL CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  starts_at   TIMESTAMPTZ NOT NULL,
  ends_at     TIMESTAMPTZ NOT NULL,
  -- needs_new_time: the business can no longer keep it and the person has not agreed another.
  status      TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked','needs_new_time','attended','missed','cancelled')),
  note        TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
  source      TEXT NOT NULL CHECK (source IN ('desk','agent')),
  call_id     UUID,
  created_by  TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CHECK (ends_at > starts_at),
  FOREIGN KEY (tenant_id, calendar_id) REFERENCES calendars(tenant_id, id),
  FOREIGN KEY (tenant_id, lead_id) REFERENCES leads(tenant_id, id),
  FOREIGN KEY (tenant_id, call_id) REFERENCES calls(tenant_id, id)
);
CREATE INDEX idx_appointments_day ON appointments(tenant_id, starts_at);
CREATE INDEX idx_appointments_phone ON appointments(tenant_id, phone_e164, starts_at);

ALTER TABLE calendars ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendars FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON calendars
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE days_off ENABLE ROW LEVEL SECURITY;
ALTER TABLE days_off FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON days_off
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON appointments
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
