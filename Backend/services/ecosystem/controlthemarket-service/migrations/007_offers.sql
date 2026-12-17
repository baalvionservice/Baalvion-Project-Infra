-- Direct offers: a brand makes a creator an offer, the creator accepts, declines or counters.
BEGIN;

-- Nobody is listed to brands unless they say yes.
ALTER TABLE ctmarket.creators ADD COLUMN open_to_offers boolean NOT NULL DEFAULT false, ADD COLUMN offer_bio text NOT NULL DEFAULT '';

CREATE TABLE ctmarket.offers (
  id bigserial PRIMARY KEY,
  brand_id bigint NOT NULL REFERENCES ctmarket.brands,
  creator_id text NOT NULL REFERENCES ctmarket.creators,
  title text NOT NULL,
  brief text NOT NULL,
  platform text NOT NULL CHECK (platform IN ('instagram','youtube','facebook','tiktok')),
  deliverable text NOT NULL,
  disclosure_tag text NOT NULL DEFAULT '#Ad',
  deadline timestamptz NOT NULL,
  -- What the creator receives. The fee on top is paid by the brand and is fixed when the offer is made.
  fee_paise bigint NOT NULL CHECK (fee_paise > 0),
  platform_fee_bps int NOT NULL CHECK (platform_fee_bps >= 0),
  counter_fee_paise bigint CHECK (counter_fee_paise > 0),
  status text NOT NULL DEFAULT 'sent' CHECK (status IN
    ('sent','countered','accepted','paid','delivered','changes','approved','completed','declined','withdrawn','cancelled')),
  expires_at timestamptz NOT NULL,
  delivery_url text,
  external_id text,
  delivered_at timestamptz,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX offers_creator ON ctmarket.offers (creator_id, id DESC);
CREATE INDEX offers_brand ON ctmarket.offers (brand_id, id DESC);
-- A video can be the delivery of one offer only.
CREATE UNIQUE INDEX offers_video_once ON ctmarket.offers (platform, external_id) WHERE external_id IS NOT NULL AND status NOT IN ('declined','withdrawn','cancelled');

-- What was said and done, shown to both sides.
CREATE TABLE ctmarket.offer_events (
  id bigserial PRIMARY KEY,
  offer_id bigint NOT NULL REFERENCES ctmarket.offers,
  actor_id text NOT NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('brand','creator','staff')),
  kind text NOT NULL,
  amount_paise bigint,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX offer_events_offer ON ctmarket.offer_events (offer_id, id);

-- Money from the brand, and money back. Money back waits for a second person.
CREATE TABLE ctmarket.offer_payments (
  id bigserial PRIMARY KEY,
  offer_id bigint NOT NULL REFERENCES ctmarket.offers,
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

-- The creator's fee is paid out through the same payouts as everything else.
ALTER TABLE ctmarket.payouts ADD COLUMN offer_id bigint REFERENCES ctmarket.offers;
CREATE UNIQUE INDEX payouts_one_per_offer ON ctmarket.payouts (offer_id) WHERE offer_id IS NOT NULL AND status <> 'failed';

-- A card payment for an offer is an order like any other.
ALTER TABLE ctmarket.orders ADD COLUMN offer_id bigint REFERENCES ctmarket.offers;
ALTER TABLE ctmarket.orders DROP CONSTRAINT orders_one_thing;
ALTER TABLE ctmarket.orders ADD CONSTRAINT orders_one_thing CHECK (num_nonnulls(plan_id, campaign_id, offer_id) = 1);

COMMIT;
