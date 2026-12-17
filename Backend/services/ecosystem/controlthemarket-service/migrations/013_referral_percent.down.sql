BEGIN;
DROP INDEX IF EXISTS ctmarket.referral_bonus_referred;
DROP INDEX IF EXISTS ctmarket.referral_bonus_once;
DELETE FROM ctmarket.creator_referral_bonuses b WHERE b.id NOT IN (SELECT min(id) FROM ctmarket.creator_referral_bonuses GROUP BY referred_id);
ALTER TABLE ctmarket.creator_referral_bonuses DROP COLUMN IF EXISTS percent_bps, DROP COLUMN IF EXISTS base_paise, DROP COLUMN IF EXISTS friend_payout_id;
ALTER TABLE ctmarket.creator_referral_bonuses ADD CONSTRAINT creator_referral_bonuses_referred_id_key UNIQUE (referred_id);
ALTER TABLE ctmarket.creators ADD COLUMN referral_bonus_paise bigint NOT NULL DEFAULT 0 CHECK (referral_bonus_paise >= 0), DROP COLUMN IF EXISTS referral_bps;
COMMIT;
