-- The creator media kit: platforms with their figures, audience and rates, so brands can choose. Run after 031.
BEGIN;
ALTER TABLE brand.media_creators
    ADD COLUMN platforms JSONB NOT NULL DEFAULT '[]',
    ADD COLUMN audience JSONB NOT NULL DEFAULT '{}',
    ADD COLUMN commercial JSONB NOT NULL DEFAULT '{}',
    ADD COLUMN phone VARCHAR(30),
    ADD COLUMN total_followers BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN kit_updated_at TIMESTAMPTZ,
    ADD COLUMN kit_checked_at TIMESTAMPTZ,
    ADD COLUMN kit_checked_by VARCHAR(64);
CREATE INDEX media_creators_followers ON brand.media_creators (status, listed_consent, total_followers);
COMMIT;
