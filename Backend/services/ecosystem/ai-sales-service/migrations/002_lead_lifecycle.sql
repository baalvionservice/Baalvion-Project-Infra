-- Lead stages, do-not-contact lists, calling hours, retries and the outreach queue.

ALTER TABLE workspaces
  ADD COLUMN timezone             TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  ADD COLUMN contact_start_minute INTEGER NOT NULL DEFAULT 600,
  ADD COLUMN contact_end_minute   INTEGER NOT NULL DEFAULT 1140,
  -- 0 is Sunday.
  ADD COLUMN contact_days         SMALLINT[] NOT NULL DEFAULT '{1,2,3,4,5,6}',
  ADD COLUMN max_attempts         INTEGER NOT NULL DEFAULT 4 CHECK (max_attempts BETWEEN 1 AND 10),
  ADD COLUMN retry_base_minutes   INTEGER NOT NULL DEFAULT 60 CHECK (retry_base_minutes BETWEEN 15 AND 1440),
  -- Outer limits no workspace can widen: never before 09:00 or after 21:00.
  ADD CONSTRAINT contact_window CHECK (
    contact_start_minute >= 540 AND contact_end_minute <= 1260
    AND contact_end_minute - contact_start_minute >= 60
  ),
  ADD CONSTRAINT contact_days_valid CHECK (
    cardinality(contact_days) BETWEEN 1 AND 7 AND contact_days <@ '{0,1,2,3,4,5,6}'::smallint[]
  );

ALTER TABLE leads
  ADD COLUMN timezone         TEXT,
  ADD COLUMN duplicate_review TEXT CHECK (duplicate_review IN ('pending','distinct','duplicate')),
  ADD CONSTRAINT lead_stage CHECK (status IN (
    'new','consent_pending','eligible','queued','contacting','connected','qualified',
    'follow_up','visit_booked','visit_completed','won','lost','do_not_contact'
  ));
CREATE INDEX idx_leads_stage ON leads(tenant_id, status);

CREATE TABLE lead_events (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id  UUID NOT NULL,
  lead_id    UUID NOT NULL,
  from_stage TEXT NOT NULL,
  to_stage   TEXT NOT NULL,
  reason     TEXT NOT NULL,
  actor_id   TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, lead_id) REFERENCES leads(tenant_id, id)
);
CREATE INDEX idx_lead_events ON lead_events(tenant_id, lead_id, id);
CREATE TRIGGER lead_events_append_only BEFORE UPDATE OR DELETE ON lead_events
  FOR EACH ROW EXECUTE FUNCTION reject_mutation();

-- Do-not-contact entries for one customer. Removing one is recorded, not deleted.
CREATE TABLE suppressions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      UUID NOT NULL REFERENCES workspaces(id),
  kind           TEXT NOT NULL CHECK (kind IN ('phone','email')),
  value          TEXT NOT NULL,
  reason         TEXT NOT NULL CHECK (char_length(reason) BETWEEN 2 AND 300),
  created_by     TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  removed_by     TEXT,
  removed_at     TIMESTAMPTZ,
  removal_reason TEXT,
  UNIQUE (tenant_id, id)
);
CREATE UNIQUE INDEX uq_suppression_active ON suppressions(tenant_id, kind, value) WHERE removed_at IS NULL;

-- Do-not-contact entries that apply to every customer. Managed by platform staff only.
CREATE TABLE platform_suppressions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind           TEXT NOT NULL CHECK (kind IN ('phone','email')),
  value          TEXT NOT NULL,
  reason         TEXT NOT NULL CHECK (char_length(reason) BETWEEN 2 AND 300),
  created_by     TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  removed_by     TEXT,
  removed_at     TIMESTAMPTZ,
  removal_reason TEXT
);
CREATE UNIQUE INDEX uq_platform_suppression_active ON platform_suppressions(kind, value) WHERE removed_at IS NULL;

CREATE TABLE outreach_tasks (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        UUID NOT NULL,
  lead_id          UUID NOT NULL,
  channel          TEXT NOT NULL CHECK (channel IN ('voice','whatsapp','email','sms')),
  status           TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','claimed','done','cancelled')),
  not_before       TIMESTAMPTZ NOT NULL,
  attempts         INTEGER NOT NULL DEFAULT 0,
  lease_expires_at TIMESTAMPTZ,
  closed_reason    TEXT,
  created_by       TEXT NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, lead_id) REFERENCES leads(tenant_id, id)
);
-- One open task per lead: two clicks or two workers cannot line up two calls.
CREATE UNIQUE INDEX uq_task_open ON outreach_tasks(tenant_id, lead_id) WHERE status IN ('waiting','claimed');
CREATE INDEX idx_task_due ON outreach_tasks(tenant_id, status, not_before);

CREATE TABLE contact_attempts (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      UUID NOT NULL,
  task_id        UUID NOT NULL,
  lead_id        UUID NOT NULL,
  channel        TEXT NOT NULL,
  attempt_number INTEGER NOT NULL,
  claimed_by     TEXT NOT NULL,
  started_at     TIMESTAMPTZ NOT NULL,
  outcome        TEXT CHECK (outcome IN ('reached','no_answer','busy','failed','invalid_contact','opted_out','unknown')),
  note           TEXT,
  ended_at       TIMESTAMPTZ,
  UNIQUE (tenant_id, task_id, attempt_number),
  FOREIGN KEY (tenant_id, task_id) REFERENCES outreach_tasks(tenant_id, id),
  FOREIGN KEY (tenant_id, lead_id) REFERENCES leads(tenant_id, id)
);

ALTER TABLE lead_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON lead_events
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE suppressions ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppressions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON suppressions
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE outreach_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE outreach_tasks FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON outreach_tasks
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE contact_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_attempts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON contact_attempts
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
