BEGIN;
ALTER TABLE brand.media_research_subscription_payments DROP COLUMN IF EXISTS international;
DROP TABLE IF EXISTS brand.media_research_user_regions;
COMMIT;
