-- Creators at scale: many countries, many staff, millions of rows. Run after 032 (032_media_creator_kit).
-- 1. Each creator's own time zone, language and payout currency, so dates, numbers and money show the way they expect.
-- 2. Staff search uses trigram indexes, so "contains" search stays fast with millions of creators.
-- 3. Indexes for the filters staff use most: country, manager, niche, relationship.
-- The table is still small in production, so plain CREATE INDEX is fine. On a table that is already
-- large, run each CREATE INDEX on its own as CREATE INDEX CONCURRENTLY, outside a transaction.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

BEGIN;
ALTER TABLE brand.media_creators
    ADD COLUMN IF NOT EXISTS timezone VARCHAR(64),
    ADD COLUMN IF NOT EXISTS language VARCHAR(12),
    ADD COLUMN IF NOT EXISTS payout_currency VARCHAR(3);

CREATE INDEX IF NOT EXISTS media_creators_name_trgm ON brand.media_creators USING gin (display_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS media_creators_email_trgm ON brand.media_creators USING gin (email gin_trgm_ops);
CREATE INDEX IF NOT EXISTS media_creators_channel_trgm ON brand.media_creators USING gin (channel_url gin_trgm_ops);
CREATE INDEX IF NOT EXISTS media_creators_niche_trgm ON brand.media_creators USING gin (niche gin_trgm_ops);
CREATE INDEX IF NOT EXISTS media_creators_email_lower ON brand.media_creators (lower(email));
CREATE INDEX IF NOT EXISTS media_creators_country_status ON brand.media_creators (country, status, id DESC);
CREATE INDEX IF NOT EXISTS media_creators_manager_status ON brand.media_creators (manager_user_id, status, id DESC) WHERE manager_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS media_creators_relationship_status ON brand.media_creators (relationship, status, id DESC);
CREATE INDEX IF NOT EXISTS media_creators_status_id ON brand.media_creators (status, id DESC);
CREATE INDEX IF NOT EXISTS media_earnings_creator_id_desc ON brand.media_earnings (creator_id, id DESC);
COMMIT;
