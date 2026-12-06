-- What businesses buy, what each bought, and what has been received from them.
-- No money is collected here: platform staff record payments made some other way.

-- Platform data. A plan is retired and replaced, never edited.
CREATE TABLE plans (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  currency            TEXT NOT NULL CHECK (currency IN ('USD','INR','AED','SGD','GBP')),
  price               NUMERIC(14,2) NOT NULL CHECK (price >= 0),
  billing             TEXT NOT NULL CHECK (billing IN ('yearly','lifetime')),
  -- A lifetime plan still gets this many each year: every minute has a running cost.
  minutes_per_year    INTEGER NOT NULL CHECK (minutes_per_year BETWEEN 0 AND 10000000),
  -- Empty until a price for extra minutes is decided.
  extra_minute_price  NUMERIC(12,4) CHECK (extra_minute_price >= 0),
  created_by          TEXT NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  retired_at          TIMESTAMPTZ,
  retired_by          TEXT
);

-- The terms are copied, so that what a business agreed to cannot change under it.
CREATE TABLE subscriptions (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          UUID NOT NULL REFERENCES workspaces(id),
  plan_id            UUID NOT NULL REFERENCES plans(id),
  plan_name          TEXT NOT NULL,
  currency           TEXT NOT NULL,
  price              NUMERIC(14,2) NOT NULL CHECK (price >= 0),
  billing            TEXT NOT NULL CHECK (billing IN ('yearly','lifetime')),
  minutes_per_year   INTEGER NOT NULL,
  extra_minute_price NUMERIC(12,4),
  starts_on          DATE NOT NULL,
  -- The first day not covered. Empty for a lifetime plan.
  ends_on            DATE,
  created_by         TEXT NOT NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  cancelled_at       TIMESTAMPTZ,
  cancelled_by       TEXT,
  cancel_reason      TEXT,
  UNIQUE (tenant_id, id),
  CHECK ((billing = 'lifetime') = (ends_on IS NULL)),
  CHECK (ends_on IS NULL OR ends_on > starts_on)
);
CREATE INDEX idx_subscriptions_tenant ON subscriptions(tenant_id, starts_on DESC);

CREATE TABLE subscription_payments (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id       UUID NOT NULL,
  subscription_id UUID NOT NULL,
  amount          NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  received_on     DATE NOT NULL,
  reference       TEXT NOT NULL CHECK (char_length(reference) BETWEEN 3 AND 120),
  recorded_by     TEXT NOT NULL,
  recorded_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, subscription_id) REFERENCES subscriptions(tenant_id, id)
);
-- The same bank reference entered twice is the same money.
CREATE UNIQUE INDEX uq_payment_reference ON subscription_payments(tenant_id, lower(reference));
CREATE TRIGGER payments_append_only BEFORE UPDATE OR DELETE ON subscription_payments
  FOR EACH ROW EXECUTE FUNCTION reject_mutation();

ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON subscriptions
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
CREATE POLICY platform_review ON subscriptions FOR SELECT
  USING (current_setting('app.platform_review', true) = 'on');

ALTER TABLE subscription_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_payments FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON subscription_payments
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
CREATE POLICY platform_review ON subscription_payments FOR SELECT
  USING (current_setting('app.platform_review', true) = 'on');

-- The overview counts calls across businesses. Read only.
CREATE POLICY platform_review ON calls FOR SELECT
  USING (current_setting('app.platform_review', true) = 'on');
