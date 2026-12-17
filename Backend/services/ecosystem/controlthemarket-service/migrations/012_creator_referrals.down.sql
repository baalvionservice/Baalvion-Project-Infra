BEGIN;
DROP TABLE IF EXISTS ctmarket.creator_referral_bonuses;
DROP INDEX IF EXISTS ctmarket.creators_referred_by;
DROP INDEX IF EXISTS ctmarket.creators_referral_code;
ALTER TABLE ctmarket.creators DROP COLUMN IF EXISTS referral_bonus_paise, DROP COLUMN IF EXISTS referred_at,
  DROP COLUMN IF EXISTS referred_by, DROP COLUMN IF EXISTS referral_visits, DROP COLUMN IF EXISTS referral_code;
COMMIT;
