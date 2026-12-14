-- Video versions and the creator post queue, credit plans, and YouTube connections.
BEGIN;
CREATE TABLE ctmarket.videos (
  id bigserial PRIMARY KEY,
  campaign_id bigint NOT NULL REFERENCES ctmarket.campaigns,
  original_name text NOT NULL,
  file text NOT NULL,
  size_bytes bigint NOT NULL,
  duration_seconds numeric NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ctmarket.versions (
  id bigserial PRIMARY KEY,
  video_id bigint NOT NULL REFERENCES ctmarket.videos,
  campaign_id bigint NOT NULL REFERENCES ctmarket.campaigns,
  shape text NOT NULL CHECK (shape IN ('9:16','1:1','16:9')),
  hook text NOT NULL,
  caption text NOT NULL DEFAULT '',
  start_seconds numeric NOT NULL DEFAULT 0,
  credits int NOT NULL CHECK (credits >= 0),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','rendering','ready','failed')),
  review text NOT NULL DEFAULT 'pending' CHECK (review IN ('pending','approved','rejected')),
  file text,
  error text,
  assigned_to text REFERENCES ctmarket.creators,
  assigned_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX versions_campaign ON ctmarket.versions (campaign_id);
CREATE INDEX versions_queued ON ctmarket.versions (id) WHERE status='queued';

ALTER TABLE ctmarket.posts ADD COLUMN version_id bigint REFERENCES ctmarket.versions;
ALTER TABLE ctmarket.posts ADD COLUMN posted_by_platform boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX posts_one_per_version ON ctmarket.posts (version_id) WHERE status <> 'rejected';

CREATE TABLE ctmarket.plans (
  id bigserial PRIMARY KEY,
  name text NOT NULL,
  price_minor bigint NOT NULL CHECK (price_minor > 0),
  currency text NOT NULL CHECK (currency IN ('USD','INR')),
  credits int NOT NULL CHECK (credits > 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ctmarket.orders (
  id bigserial PRIMARY KEY,
  brand_id bigint NOT NULL REFERENCES ctmarket.brands,
  plan_id bigint NOT NULL REFERENCES ctmarket.plans,
  amount_minor bigint NOT NULL,
  currency text NOT NULL,
  credits int NOT NULL,
  provider_link_id text UNIQUE,
  provider_payment_id text,
  status text NOT NULL DEFAULT 'created' CHECK (status IN ('created','paid')),
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

-- Signed ledger. A brand's balance is the sum; a reference can only be used once.
CREATE TABLE ctmarket.credit_entries (
  id bigserial PRIMARY KEY,
  brand_id bigint NOT NULL REFERENCES ctmarket.brands,
  credits int NOT NULL CHECK (credits <> 0),
  reason text NOT NULL,
  reference text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ctmarket.youtube_connections (
  creator_id text PRIMARY KEY REFERENCES ctmarket.creators,
  channel_id text NOT NULL UNIQUE,
  channel_title text NOT NULL,
  tokens_encrypted text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ctmarket.oauth_states (
  state text PRIMARY KEY,
  user_id text NOT NULL,
  expires_at timestamptz NOT NULL
);
COMMIT;
