-- Creator referrals now pay a share of what the invited creator earns for a set time,
-- instead of one flat bonus. Nothing was ever earned under the flat bonus (it was off).
BEGIN;
ALTER TABLE ctmarket.creators
  ADD COLUMN referral_bps int NOT NULL DEFAULT 0 CHECK (referral_bps BETWEEN 0 AND 10000),
  DROP COLUMN referral_bonus_paise;
ALTER TABLE ctmarket.creator_referral_bonuses DROP CONSTRAINT creator_referral_bonuses_referred_id_key;
ALTER TABLE ctmarket.creator_referral_bonuses
  ADD COLUMN friend_payout_id bigint REFERENCES ctmarket.payouts,
  ADD COLUMN base_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN percent_bps int NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX referral_bonus_once ON ctmarket.creator_referral_bonuses (friend_payout_id) WHERE friend_payout_id IS NOT NULL;
CREATE INDEX referral_bonus_referred ON ctmarket.creator_referral_bonuses (referred_id);
COMMIT;
