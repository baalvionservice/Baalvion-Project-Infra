-- Email notices, brand team members, tax invoices and tax deducted, gateway payouts,
-- monthly plans, unusual-view flags and removal of old video files.
BEGIN;
ALTER TABLE ctmarket.notifications
  ADD COLUMN email_state text NOT NULL DEFAULT 'none' CHECK (email_state IN ('none','queued','sending','sent','failed'));
CREATE INDEX notifications_queued ON ctmarket.notifications (id) WHERE email_state='queued';

-- People other than the owner who work on a brand's campaigns. One person belongs to one brand.
CREATE TABLE ctmarket.brand_members (
  id bigserial PRIMARY KEY,
  brand_id bigint NOT NULL REFERENCES ctmarket.brands,
  email text NOT NULL,
  user_id text UNIQUE,
  token_hash text UNIQUE,
  status text NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','active')),
  invited_by text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  joined_at timestamptz
);
CREATE UNIQUE INDEX brand_members_email ON ctmarket.brand_members (brand_id, lower(email));

-- Tax invoices and credit notes. The details are copied in, so a later change never alters an issued one.
CREATE TABLE ctmarket.invoices (
  id bigserial PRIMARY KEY,
  number text NOT NULL UNIQUE,
  kind text NOT NULL CHECK (kind IN ('invoice','credit_note')),
  fy text NOT NULL,
  seq int NOT NULL,
  brand_id bigint NOT NULL REFERENCES ctmarket.brands,
  source text NOT NULL UNIQUE,
  description text NOT NULL,
  total_paise bigint NOT NULL CHECK (total_paise > 0),
  taxable_paise bigint NOT NULL,
  cgst_paise bigint NOT NULL DEFAULT 0,
  sgst_paise bigint NOT NULL DEFAULT 0,
  igst_paise bigint NOT NULL DEFAULT 0,
  gst_percent numeric NOT NULL,
  supplier jsonb NOT NULL,
  buyer jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, fy, seq)
);

ALTER TABLE ctmarket.payouts
  ADD COLUMN tds_paise bigint NOT NULL DEFAULT 0 CHECK (tds_paise >= 0 AND tds_paise <= amount_paise),
  ADD COLUMN provider_payout_id text UNIQUE,
  ADD COLUMN provider_status text;
ALTER TABLE ctmarket.payouts DROP CONSTRAINT payouts_status_check;
ALTER TABLE ctmarket.payouts ADD CONSTRAINT payouts_status_check CHECK (status IN ('prepared','approved','sending','paid','failed'));

ALTER TABLE ctmarket.plans ADD COLUMN provider_plan_id text;
CREATE TABLE ctmarket.subscriptions (
  id bigserial PRIMARY KEY,
  brand_id bigint NOT NULL REFERENCES ctmarket.brands,
  plan_id bigint NOT NULL REFERENCES ctmarket.plans,
  provider_id text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'created' CHECK (status IN ('created','active','halted','cancelled','completed')),
  cancel_at_end boolean NOT NULL DEFAULT false,
  current_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE ctmarket.snapshots ADD COLUMN likes bigint, ADD COLUMN comments bigint;
-- Something odd about a post's numbers, for staff to look at. It holds the post's money until decided.
CREATE TABLE ctmarket.post_flags (
  id bigserial PRIMARY KEY,
  post_id bigint NOT NULL REFERENCES ctmarket.posts,
  rule text NOT NULL,
  detail text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','dismissed','confirmed')),
  decided_by text,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, rule)
);

ALTER TABLE ctmarket.videos ADD COLUMN removed_at timestamptz;
COMMIT;
