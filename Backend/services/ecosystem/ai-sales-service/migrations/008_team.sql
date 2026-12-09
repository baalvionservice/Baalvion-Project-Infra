-- The people who sell the platform, the businesses they visit, and invitations.
--
-- These are Baalvion's own records, not a customer's, so they are filtered by the service
-- rather than by workspace row-level security.

ALTER TABLE workspace_members ADD COLUMN display_name TEXT CHECK (char_length(display_name) BETWEEN 2 AND 120);

CREATE TABLE salespeople (
  user_id    TEXT PRIMARY KEY,
  name       TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  areas      TEXT[] NOT NULL DEFAULT '{}',
  added_by   TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  removed_by TEXT,
  removed_at TIMESTAMPTZ
);

CREATE TABLE customers (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_name  TEXT NOT NULL CHECK (char_length(business_name) BETWEEN 2 AND 120),
  industry       TEXT NOT NULL,
  contact_name   TEXT NOT NULL CHECK (char_length(contact_name) BETWEEN 2 AND 120),
  contact_phone  TEXT CHECK (contact_phone ~ '^\+[1-9][0-9]{7,14}$'),
  country        TEXT NOT NULL CHECK (country ~ '^[A-Z]{2}$'),
  area           TEXT NOT NULL CHECK (char_length(area) BETWEEN 2 AND 80),
  notes          TEXT NOT NULL DEFAULT '',
  status         TEXT NOT NULL DEFAULT 'visited' CHECK (status IN ('visited','interested','not_interested','joined')),
  salesperson_id TEXT NOT NULL,
  workspace_id   UUID REFERENCES workspaces(id),
  created_by     TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((status = 'joined') = (workspace_id IS NOT NULL))
);
-- Two salespeople must not knock on the same door without knowing.
CREATE UNIQUE INDEX uq_customer_phone ON customers(contact_phone) WHERE contact_phone IS NOT NULL;
CREATE INDEX idx_customers_owner ON customers(salesperson_id, updated_at DESC);

-- One practice account per salesperson and industry, to show a business what it would get.
CREATE TABLE demo_accounts (
  user_id      TEXT NOT NULL,
  industry     TEXT NOT NULL,
  workspace_id UUID NOT NULL REFERENCES workspaces(id),
  PRIMARY KEY (user_id, industry)
);

-- A single-use link. Only a hash of it is stored.
CREATE TABLE invitations (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind           TEXT NOT NULL CHECK (kind IN ('customer','member','salesperson')),
  token_hash     TEXT NOT NULL UNIQUE,
  customer_id    UUID REFERENCES customers(id),
  tenant_id      UUID REFERENCES workspaces(id),
  role           TEXT CHECK (role IN ('owner','manager','sales')),
  person_name    TEXT,
  areas          TEXT[],
  created_by     TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at     TIMESTAMPTZ NOT NULL,
  accepted_by    TEXT,
  -- As typed by the person who accepted. A label for their colleagues, not proof of identity.
  accepted_name  TEXT,
  accepted_at    TIMESTAMPTZ,
  revoked_by     TEXT,
  revoked_at     TIMESTAMPTZ,
  CHECK (kind <> 'customer' OR customer_id IS NOT NULL),
  CHECK (kind <> 'member' OR (tenant_id IS NOT NULL AND role IS NOT NULL)),
  CHECK (kind <> 'salesperson' OR (person_name IS NOT NULL AND areas IS NOT NULL))
);
CREATE INDEX idx_invitations_customer ON invitations(customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX idx_invitations_tenant ON invitations(tenant_id, created_at DESC) WHERE tenant_id IS NOT NULL;

CREATE TABLE sales_events (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id   TEXT NOT NULL,
  action     TEXT NOT NULL,
  entity_id  TEXT NOT NULL,
  detail     JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER sales_events_append_only BEFORE UPDATE OR DELETE ON sales_events
  FOR EACH ROW EXECUTE FUNCTION reject_mutation();
