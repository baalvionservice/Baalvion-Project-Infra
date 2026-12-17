-- Affiliate program: anyone can apply; once approved they get a link. A company that signs up through the
-- link and pays for its first monthly plan earns the affiliate a share of that first payment, released after a hold.
BEGIN;

CREATE TABLE ctmarket.affiliates (
  id bigserial PRIMARY KEY,
  user_id text NOT NULL UNIQUE,
  name text NOT NULL,
  email text NOT NULL,
  channel text NOT NULL,
  website text,
  code text UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','suspended')),
  status_note text,
  decided_by text,
  decided_at timestamptz,
  payout_encrypted text,
  payout_hint text,
  terms_version text NOT NULL,
  visits int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE ctmarket.brands
  ADD COLUMN referred_by bigint REFERENCES ctmarket.affiliates,
  ADD COLUMN referred_at timestamptz;

CREATE TABLE ctmarket.affiliate_payouts (
  id bigserial PRIMARY KEY,
  affiliate_id bigint NOT NULL REFERENCES ctmarket.affiliates,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  status text NOT NULL DEFAULT 'prepared' CHECK (status IN ('prepared','approved','paid','failed')),
  prepared_by text NOT NULL,
  approved_by text,
  reference text UNIQUE,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz,
  CONSTRAINT affiliate_two_people CHECK (approved_by IS NULL OR approved_by <> prepared_by)
);

-- One commission per company: only its first monthly payment counts.
CREATE TABLE ctmarket.affiliate_commissions (
  id bigserial PRIMARY KEY,
  affiliate_id bigint NOT NULL REFERENCES ctmarket.affiliates,
  brand_id bigint NOT NULL UNIQUE REFERENCES ctmarket.brands,
  source text NOT NULL UNIQUE,
  base_paise bigint NOT NULL CHECK (base_paise > 0),
  percent_bps int NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  status text NOT NULL DEFAULT 'held' CHECK (status IN ('held','void')),
  releases_at timestamptz NOT NULL,
  payout_id bigint REFERENCES ctmarket.affiliate_payouts,
  void_reason text,
  voided_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX affiliate_commissions_affiliate ON ctmarket.affiliate_commissions (affiliate_id);

COMMIT;
