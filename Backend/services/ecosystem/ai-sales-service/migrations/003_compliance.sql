-- Telephone calling compliance: what a customer declared, what an administrator approved,
-- preference-register results and complaints. Phone calls are refused until approved.

CREATE TABLE compliance_profiles (
  tenant_id                 UUID PRIMARY KEY REFERENCES workspaces(id),
  status                    TEXT NOT NULL DEFAULT 'not_submitted' CHECK (status IN (
                              'not_submitted','documents_pending','under_review','approved','rejected','suspended')),
  details                   JSONB NOT NULL DEFAULT '{}',
  -- Encrypted by the service; the last four characters are kept for display.
  pan_ciphertext            TEXT,
  pan_last4                 TEXT,
  -- Raised on every edit, so an approval can never apply to text the reviewer did not see.
  revision                  INTEGER NOT NULL DEFAULT 1,
  submitted_at              TIMESTAMPTZ,
  submitted_by              TEXT,
  approved_use_cases        TEXT[],
  approved_numbers          TEXT,
  valid_until               DATE,
  requires_preference_check BOOLEAN,
  preference_check_days     INTEGER CHECK (preference_check_days BETWEEN 1 AND 365),
  updated_by                TEXT NOT NULL,
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (status <> 'approved' OR (approved_use_cases IS NOT NULL AND approved_numbers IS NOT NULL))
);

CREATE TABLE compliance_decisions (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id   UUID NOT NULL REFERENCES workspaces(id),
  revision    INTEGER NOT NULL,
  decision    TEXT NOT NULL,
  from_status TEXT NOT NULL,
  to_status   TEXT NOT NULL,
  note        TEXT NOT NULL,
  approval    JSONB,
  actor_id    TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_decisions ON compliance_decisions(tenant_id, id);

-- Results of checking a number against the national preference register, entered by a person.
CREATE TABLE preference_checks (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id   UUID NOT NULL REFERENCES workspaces(id),
  phone_e164  TEXT NOT NULL CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  result      TEXT NOT NULL CHECK (result IN ('clear','blocked')),
  source      TEXT NOT NULL,
  checked_at  TIMESTAMPTZ NOT NULL,
  recorded_by TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_preference_phone ON preference_checks(tenant_id, phone_e164, checked_at DESC, id DESC);

CREATE TABLE complaints (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID NOT NULL REFERENCES workspaces(id),
  lead_id     UUID,
  phone_e164  TEXT,
  email       TEXT,
  description TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  resolution  TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  recorded_by TEXT NOT NULL,
  resolved_by TEXT,
  resolved_at TIMESTAMPTZ,
  FOREIGN KEY (tenant_id, lead_id) REFERENCES leads(tenant_id, id),
  CHECK (status = 'open' OR resolution IS NOT NULL)
);
CREATE INDEX idx_complaints ON complaints(tenant_id, received_at DESC);

CREATE TRIGGER decisions_append_only BEFORE UPDATE OR DELETE ON compliance_decisions
  FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER preference_append_only BEFORE UPDATE OR DELETE ON preference_checks
  FOR EACH ROW EXECUTE FUNCTION reject_mutation();

ALTER TABLE compliance_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE compliance_profiles FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON compliance_profiles
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
-- Platform staff need the review queue across customers. Read only, and only the profile row.
CREATE POLICY platform_review ON compliance_profiles FOR SELECT
  USING (current_setting('app.platform_review', true) = 'on');

ALTER TABLE compliance_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE compliance_decisions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON compliance_decisions
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE preference_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE preference_checks FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON preference_checks
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaints FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON complaints
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
