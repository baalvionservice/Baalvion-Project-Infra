BEGIN;
DROP TABLE IF EXISTS ctmarket.affiliate_commissions;
DROP TABLE IF EXISTS ctmarket.affiliate_payouts;
ALTER TABLE ctmarket.brands DROP COLUMN IF EXISTS referred_at, DROP COLUMN IF EXISTS referred_by;
DROP TABLE IF EXISTS ctmarket.affiliates;
COMMIT;
