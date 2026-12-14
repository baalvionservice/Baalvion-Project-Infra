-- Removes versions, plans, credits and YouTube connections. Take a backup first.
BEGIN;
DROP INDEX IF EXISTS ctmarket.posts_one_per_version;
ALTER TABLE ctmarket.posts DROP COLUMN IF EXISTS version_id, DROP COLUMN IF EXISTS posted_by_platform;
DROP TABLE IF EXISTS ctmarket.oauth_states, ctmarket.youtube_connections, ctmarket.credit_entries,
  ctmarket.orders, ctmarket.plans, ctmarket.versions, ctmarket.videos;
COMMIT;
