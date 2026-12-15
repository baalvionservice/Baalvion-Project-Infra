-- A creator can invite other creators. When the invited creator is paid for the first time, the
-- inviter earns a flat bonus, held for a few days and then paid out with their other earnings.
BEGIN;
ALTER TABLE ctmarket.creators
  ADD COLUMN referral_code text,
  ADD COLUMN referral_visits int NOT NULL DEFAULT 0,
  ADD COLUMN referred_by text REFERENCES ctmarket.creators (user_id),
  ADD COLUMN referred_at timestamptz,
  ADD COLUMN referral_bonus_paise bigint NOT NULL DEFAULT 0 CHECK (referral_bonus_paise >= 0);
CREATE UNIQUE INDEX creators_referral_code ON ctmarket.creators (referral_code) WHERE referral_code IS NOT NULL;
CREATE INDEX creators_referred_by ON ctmarket.creators (referred_by) WHERE referred_by IS NOT NULL;

CREATE TABLE ctmarket.creator_referral_bonuses (
  id bigserial PRIMARY KEY,
  referrer_id text NOT NULL REFERENCES ctmarket.creators (user_id),
  referred_id text NOT NULL UNIQUE REFERENCES ctmarket.creators (user_id),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  status text NOT NULL DEFAULT 'held' CHECK (status IN ('held','void')),
  releases_at timestamptz NOT NULL,
  payout_id bigint REFERENCES ctmarket.payouts,
  void_reason text,
  voided_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT not_self CHECK (referrer_id <> referred_id)
);
CREATE INDEX referral_bonus_referrer ON ctmarket.creator_referral_bonuses (referrer_id);
COMMIT;
