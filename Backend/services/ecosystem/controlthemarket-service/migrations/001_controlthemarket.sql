-- Control The Market: creator performance campaigns. Own schema; nothing shared with the media (MCN) tables.
-- All money is BIGINT paise. Roll back with 001_ctmarket.down.sql.
BEGIN;
CREATE SCHEMA IF NOT EXISTS ctmarket;

CREATE TABLE ctmarket.staff (
  user_id text PRIMARY KEY,
  name text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin','campaign_manager','moderator','finance')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ctmarket.creators (
  user_id text PRIMARY KEY,
  display_name text NOT NULL,
  handle text NOT NULL,
  email text NOT NULL,
  phone text,
  country text NOT NULL,
  language text NOT NULL,
  categories text[] NOT NULL DEFAULT '{}',
  terms_accepted_at timestamptz NOT NULL,
  terms_version text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  kyc_status text NOT NULL DEFAULT 'none' CHECK (kyc_status IN ('none','submitted','verified','rejected')),
  payout_encrypted text,
  payout_hint text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX creators_handle ON ctmarket.creators (lower(handle));

CREATE TABLE ctmarket.social_accounts (
  id bigserial PRIMARY KEY,
  creator_id text NOT NULL REFERENCES ctmarket.creators,
  platform text NOT NULL CHECK (platform IN ('instagram','youtube','facebook','tiktok')),
  url text NOT NULL,
  check_code text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX social_url ON ctmarket.social_accounts (lower(url)) WHERE status <> 'rejected';

CREATE TABLE ctmarket.brands (
  id bigserial PRIMARY KEY,
  owner_user_id text NOT NULL UNIQUE,
  name text NOT NULL,
  legal_name text NOT NULL,
  website text,
  gstin text,
  contact_email text NOT NULL,
  contact_phone text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ctmarket.campaigns (
  id bigserial PRIMARY KEY,
  brand_id bigint NOT NULL REFERENCES ctmarket.brands,
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  objective text NOT NULL,
  brief text NOT NULL,
  asset_url text,
  landing_url text,
  allowed_edits text NOT NULL DEFAULT '',
  disclosure_tag text NOT NULL DEFAULT '#Ad',
  prohibited_claims text NOT NULL DEFAULT '',
  platforms text[] NOT NULL,
  country text NOT NULL DEFAULT 'IN',
  language text NOT NULL DEFAULT '',
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
  requested_budget_paise bigint NOT NULL CHECK (requested_budget_paise > 0),
  creator_pool_paise bigint NOT NULL DEFAULT 0 CHECK (creator_pool_paise >= 0),
  service_fee_paise bigint NOT NULL DEFAULT 0 CHECK (service_fee_paise >= 0),
  operations_paise bigint NOT NULL DEFAULT 0 CHECK (operations_paise >= 0),
  activation_minimum_paise bigint NOT NULL DEFAULT 0 CHECK (activation_minimum_paise >= 0),
  rate_paise_per_million bigint NOT NULL DEFAULT 1000000 CHECK (rate_paise_per_million > 0),
  settle_days int NOT NULL DEFAULT 7 CHECK (settle_days >= 0),
  formula_version int NOT NULL DEFAULT 1,
  funded_paise bigint NOT NULL DEFAULT 0 CHECK (funded_paise >= 0),
  accrued_paise bigint NOT NULL DEFAULT 0 CHECK (accrued_paise >= 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN
    ('draft','review','priced','funded','active','paused','capped','completed','reconciled','settled','rejected','cancelled')),
  status_note text,
  brand_approved_at timestamptz,
  public_listed boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- The last line of defence: rewards can never pass the pool, whatever the application does.
  CONSTRAINT never_over_pool CHECK (accrued_paise <= creator_pool_paise)
);

CREATE TABLE ctmarket.funding_entries (
  id bigserial PRIMARY KEY,
  campaign_id bigint NOT NULL REFERENCES ctmarket.campaigns,
  kind text NOT NULL CHECK (kind IN ('receipt','refund')),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  method text NOT NULL,
  reference text NOT NULL,
  status text NOT NULL CHECK (status IN ('pending','approved','rejected')),
  recorded_by text NOT NULL,
  approved_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, reference)
);

CREATE TABLE ctmarket.cost_entries (
  id bigserial PRIMARY KEY,
  campaign_id bigint NOT NULL REFERENCES ctmarket.campaigns,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  note text NOT NULL,
  recorded_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ctmarket.participations (
  id bigserial PRIMARY KEY,
  campaign_id bigint NOT NULL REFERENCES ctmarket.campaigns,
  creator_id text NOT NULL REFERENCES ctmarket.creators,
  status text NOT NULL DEFAULT 'applied' CHECK (status IN ('applied','accepted','rejected')),
  terms_accepted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, creator_id)
);

CREATE TABLE ctmarket.posts (
  id bigserial PRIMARY KEY,
  campaign_id bigint NOT NULL REFERENCES ctmarket.campaigns,
  creator_id text NOT NULL REFERENCES ctmarket.creators,
  platform text NOT NULL CHECK (platform IN ('instagram','youtube','facebook','tiktok')),
  url text NOT NULL,
  external_id text NOT NULL,
  published_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','approved','rejected')),
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- One video can only ever be claimed once, across every campaign and creator.
CREATE UNIQUE INDEX posts_once ON ctmarket.posts (platform, external_id) WHERE status <> 'rejected';

CREATE TABLE ctmarket.snapshots (
  id bigserial PRIMARY KEY,
  post_id bigint NOT NULL REFERENCES ctmarket.posts,
  views bigint NOT NULL CHECK (views >= 0),
  source text NOT NULL CHECK (source IN ('creator_evidence','staff_checked','platform_api')),
  metric text NOT NULL DEFAULT 'platform reported views',
  evidence_url text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','rejected')),
  taken_at timestamptz NOT NULL DEFAULT now(),
  recorded_by text NOT NULL,
  reviewed_by text,
  reviewed_at timestamptz,
  review_note text
);
CREATE INDEX snapshots_post ON ctmarket.snapshots (post_id, taken_at DESC);

CREATE TABLE ctmarket.payouts (
  id bigserial PRIMARY KEY,
  creator_id text NOT NULL REFERENCES ctmarket.creators,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  status text NOT NULL DEFAULT 'prepared' CHECK (status IN ('prepared','approved','paid','failed')),
  prepared_by text NOT NULL,
  approved_by text,
  reference text UNIQUE,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz,
  CONSTRAINT two_people CHECK (approved_by IS NULL OR approved_by <> prepared_by)
);

CREATE TABLE ctmarket.reward_entries (
  id bigserial PRIMARY KEY,
  campaign_id bigint NOT NULL REFERENCES ctmarket.campaigns,
  creator_id text NOT NULL REFERENCES ctmarket.creators,
  post_id bigint NOT NULL REFERENCES ctmarket.posts,
  snapshot_id bigint NOT NULL UNIQUE REFERENCES ctmarket.snapshots,
  amount_paise bigint NOT NULL CHECK (amount_paise <> 0),
  views bigint NOT NULL,
  rate_paise_per_million bigint NOT NULL,
  formula_version int NOT NULL,
  payout_id bigint REFERENCES ctmarket.payouts,
  approved_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reward_creator ON ctmarket.reward_entries (creator_id);

CREATE TABLE ctmarket.disputes (
  id bigserial PRIMARY KEY,
  creator_id text NOT NULL REFERENCES ctmarket.creators,
  post_id bigint NOT NULL REFERENCES ctmarket.posts,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  resolution text,
  resolved_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ctmarket.notifications (
  id bigserial PRIMARY KEY,
  user_id text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ctmarket.enquiries (
  id bigserial PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  company text,
  topic text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','proposal','won','lost')),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ctmarket.audit_events (
  id bigserial PRIMARY KEY,
  actor_id text NOT NULL,
  action text NOT NULL,
  subject text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION ctmarket.audit_is_append_only() RETURNS trigger LANGUAGE plpgsql AS
$$ BEGIN RAISE EXCEPTION 'audit events cannot be changed'; END $$;
CREATE TRIGGER audit_no_change BEFORE UPDATE OR DELETE ON ctmarket.audit_events
  FOR EACH ROW EXECUTE FUNCTION ctmarket.audit_is_append_only();
COMMIT;
