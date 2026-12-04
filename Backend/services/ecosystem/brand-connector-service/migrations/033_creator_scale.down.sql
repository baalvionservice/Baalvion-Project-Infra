BEGIN;
DROP INDEX IF EXISTS brand.media_earnings_creator_id_desc;
DROP INDEX IF EXISTS brand.media_creators_status_id;
DROP INDEX IF EXISTS brand.media_creators_relationship_status;
DROP INDEX IF EXISTS brand.media_creators_manager_status;
DROP INDEX IF EXISTS brand.media_creators_country_status;
DROP INDEX IF EXISTS brand.media_creators_email_lower;
DROP INDEX IF EXISTS brand.media_creators_niche_trgm;
DROP INDEX IF EXISTS brand.media_creators_channel_trgm;
DROP INDEX IF EXISTS brand.media_creators_email_trgm;
DROP INDEX IF EXISTS brand.media_creators_name_trgm;
ALTER TABLE brand.media_creators DROP COLUMN IF EXISTS payout_currency, DROP COLUMN IF EXISTS language, DROP COLUMN IF EXISTS timezone;
COMMIT;
-- pg_trgm is left installed: other tables may use it.
