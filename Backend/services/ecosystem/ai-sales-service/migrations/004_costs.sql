-- What a minute of calling costs the platform, and the prices it is sold at.
-- Platform data: only platform staff can reach it. Rows are retired, never edited,
-- so earlier quotes stay readable while providers are being negotiated with.

CREATE TABLE cost_rates (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  component         TEXT NOT NULL CHECK (component IN ('telephony','voice_agent','speech_to_text','text_to_speech','language_model','infrastructure','other')),
  provider          TEXT NOT NULL,
  label             TEXT NOT NULL,
  currency          TEXT NOT NULL CHECK (currency IN ('INR','USD')),
  amount_per_minute NUMERIC(14,6) NOT NULL CHECK (amount_per_minute >= 0),
  -- Providers bill in blocks: 1 for per-second, 60 for per-minute.
  pulse_seconds     INTEGER NOT NULL CHECK (pulse_seconds BETWEEN 1 AND 600),
  source            TEXT NOT NULL,
  -- True only when it comes from a signed quote or an invoice.
  verified          BOOLEAN NOT NULL DEFAULT FALSE,
  created_by        TEXT NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  retired_at        TIMESTAMPTZ,
  retired_by        TEXT
);

CREATE TABLE price_tiers (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                TEXT NOT NULL,
  price_per_minute    NUMERIC(14,6) NOT NULL CHECK (price_per_minute >= 0),
  price_pulse_seconds INTEGER NOT NULL CHECK (price_pulse_seconds BETWEEN 1 AND 600),
  usd_inr             NUMERIC(10,4) CHECK (usd_inr > 0),
  created_by          TEXT NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  retired_at          TIMESTAMPTZ,
  retired_by          TEXT
);

CREATE TABLE price_tier_rates (
  tier_id UUID NOT NULL REFERENCES price_tiers(id),
  rate_id UUID NOT NULL REFERENCES cost_rates(id),
  PRIMARY KEY (tier_id, rate_id)
);
