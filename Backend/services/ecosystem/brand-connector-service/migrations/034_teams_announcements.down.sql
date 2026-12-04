BEGIN;
DROP INDEX IF EXISTS brand.media_outbox_announcement;
ALTER TABLE brand.media_outbox DROP COLUMN IF EXISTS announcement_id;
ALTER TABLE brand.media_creators DROP COLUMN IF EXISTS announcement_emails;
DROP TABLE IF EXISTS brand.media_announcements;
DROP TABLE IF EXISTS brand.media_team_members;
DROP TABLE IF EXISTS brand.media_teams;
COMMIT;
