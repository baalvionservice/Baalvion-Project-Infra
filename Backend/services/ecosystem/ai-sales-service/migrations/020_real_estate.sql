-- What a property developer sells, what each buyer is looking for, and what happens from
-- the first serious talk to the keys and after.

ALTER TABLE projects
  ADD COLUMN city                TEXT NOT NULL DEFAULT '' CHECK (char_length(city) <= 80),
  ADD COLUMN locality            TEXT NOT NULL DEFAULT '' CHECK (char_length(locality) <= 120),
  -- The registration with the property regulator, as the developer states it.
  ADD COLUMN registration_number TEXT NOT NULL DEFAULT '' CHECK (char_length(registration_number) <= 80),
  ADD COLUMN possession_note     TEXT NOT NULL DEFAULT '' CHECK (char_length(possession_note) <= 200),
  ADD COLUMN description         TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000);

CREATE TABLE units (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     UUID NOT NULL REFERENCES workspaces(id),
  project_id    UUID NOT NULL,
  code          TEXT NOT NULL CHECK (char_length(code) BETWEEN 1 AND 60),
  configuration TEXT NOT NULL CHECK (configuration IN ('1rk','1bhk','2bhk','3bhk','4bhk','villa','plot','shop','office')),
  area_sqft     NUMERIC(10,2) CHECK (area_sqft > 0),
  price         NUMERIC(14,2) CHECK (price > 0),
  currency      TEXT NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR','USD','AED','SAR','QAR','NPR','SGD','GBP','CAD','AUD')),
  floor         TEXT NOT NULL DEFAULT '' CHECK (char_length(floor) <= 40),
  note          TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 300),
  status        TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','held','booked','sold','withdrawn')),
  -- The assistant may tell callers about a home only after a manager has approved it as written.
  approved_by   TEXT,
  approved_at   TIMESTAMPTZ,
  created_by    TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, project_id) REFERENCES projects(tenant_id, id)
);
CREATE UNIQUE INDEX uq_unit_code ON units(tenant_id, project_id, lower(code));
CREATE INDEX idx_units_open ON units(tenant_id, status, configuration, price);

CREATE TABLE buyer_profiles (
  tenant_id      UUID NOT NULL,
  lead_id        UUID NOT NULL,
  configurations TEXT[] NOT NULL DEFAULT '{}'
    CHECK (configurations <@ ARRAY['1rk','1bhk','2bhk','3bhk','4bhk','villa','plot','shop','office']),
  budget_min     NUMERIC(14,2) CHECK (budget_min > 0),
  budget_max     NUMERIC(14,2) CHECK (budget_max > 0),
  currency       TEXT NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR','USD','AED','SAR','QAR','NPR','SGD','GBP','CAD','AUD')),
  area           TEXT NOT NULL DEFAULT '' CHECK (char_length(area) <= 200),
  timeline       TEXT CHECK (timeline IN ('now','3_months','6_months','12_months','later')),
  financing      TEXT CHECK (financing IN ('own_funds','loan_approved','loan_needed','not_sure')),
  purpose        TEXT CHECK (purpose IN ('own_use','investment')),
  callback       TEXT NOT NULL DEFAULT '' CHECK (char_length(callback) <= 200),
  next_step      TEXT NOT NULL DEFAULT '' CHECK (char_length(next_step) <= 300),
  next_step_on   DATE,
  updated_by     TEXT NOT NULL,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, lead_id),
  CHECK (budget_min IS NULL OR budget_max IS NULL OR budget_min <= budget_max),
  FOREIGN KEY (tenant_id, lead_id) REFERENCES leads(tenant_id, id)
);

-- A buyer who should now be looked after by a person.
CREATE TABLE handoffs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID NOT NULL,
  lead_id     UUID NOT NULL,
  call_id     UUID,
  reason      TEXT NOT NULL CHECK (char_length(reason) BETWEEN 2 AND 500),
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','taken','done')),
  taken_by    TEXT,
  taken_at    TIMESTAMPTZ,
  outcome     TEXT NOT NULL DEFAULT '' CHECK (char_length(outcome) <= 500),
  closed_by   TEXT,
  closed_at   TIMESTAMPTZ,
  created_by  TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, lead_id) REFERENCES leads(tenant_id, id),
  FOREIGN KEY (tenant_id, call_id) REFERENCES calls(tenant_id, id)
);
CREATE UNIQUE INDEX uq_handoff_waiting ON handoffs(tenant_id, lead_id) WHERE status <> 'done';

-- One buyer taking one home. Money is only written down here; none is collected.
CREATE TABLE deals (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL,
  lead_id         UUID NOT NULL,
  unit_id         UUID NOT NULL,
  status          TEXT NOT NULL DEFAULT 'held' CHECK (status IN ('held','booked','agreement','completed','cancelled')),
  hold_until      DATE,
  agreed_price    NUMERIC(14,2) CHECK (agreed_price > 0),
  currency        TEXT NOT NULL,
  token_amount    NUMERIC(14,2) CHECK (token_amount > 0),
  token_reference TEXT NOT NULL DEFAULT '' CHECK (char_length(token_reference) <= 120),
  token_on        DATE,
  checklist       TEXT[] NOT NULL DEFAULT '{}',
  cancel_reason   TEXT NOT NULL DEFAULT '' CHECK (char_length(cancel_reason) <= 300),
  created_by      TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, lead_id) REFERENCES leads(tenant_id, id),
  FOREIGN KEY (tenant_id, unit_id) REFERENCES units(tenant_id, id)
);
CREATE UNIQUE INDEX uq_deal_unit ON deals(tenant_id, unit_id) WHERE status <> 'cancelled';
CREATE INDEX idx_deals_lead ON deals(tenant_id, lead_id);

CREATE TABLE service_requests (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID NOT NULL,
  deal_id     UUID NOT NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('handover','document','payment','defect','question')),
  detail      TEXT NOT NULL CHECK (char_length(detail) BETWEEN 2 AND 500),
  due_on      DATE,
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','done')),
  resolution  TEXT NOT NULL DEFAULT '' CHECK (char_length(resolution) <= 500),
  created_by  TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_by   TEXT,
  closed_at   TIMESTAMPTZ,
  FOREIGN KEY (tenant_id, deal_id) REFERENCES deals(tenant_id, id)
);
CREATE INDEX idx_requests_open ON service_requests(tenant_id, status, due_on);

ALTER TABLE units ENABLE ROW LEVEL SECURITY;
ALTER TABLE units FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON units
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE buyer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE buyer_profiles FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON buyer_profiles
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE handoffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE handoffs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON handoffs
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE deals ENABLE ROW LEVEL SECURITY;
ALTER TABLE deals FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON deals
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));

ALTER TABLE service_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON service_requests
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
