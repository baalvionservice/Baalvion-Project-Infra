BEGIN;
DROP INDEX brand.media_creators_followers;
ALTER TABLE brand.media_creators DROP COLUMN platforms, DROP COLUMN audience, DROP COLUMN commercial, DROP COLUMN phone,
    DROP COLUMN total_followers, DROP COLUMN kit_updated_at, DROP COLUMN kit_checked_at, DROP COLUMN kit_checked_by;
COMMIT;
