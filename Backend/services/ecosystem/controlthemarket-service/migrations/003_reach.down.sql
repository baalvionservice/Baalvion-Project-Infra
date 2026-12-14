-- Removes connections, publishing jobs and campaign card payments. Take a backup first.
BEGIN;
DROP TABLE IF EXISTS ctmarket.publish_jobs;
CREATE TABLE ctmarket.youtube_connections (
  creator_id text PRIMARY KEY REFERENCES ctmarket.creators,
  channel_id text NOT NULL UNIQUE,
  channel_title text NOT NULL,
  tokens_encrypted text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO ctmarket.youtube_connections (creator_id, channel_id, channel_title, tokens_encrypted)
  SELECT creator_id, external_id, title, tokens_encrypted FROM ctmarket.connections WHERE platform='youtube';
DROP TABLE ctmarket.connections;
DELETE FROM ctmarket.orders WHERE campaign_id IS NOT NULL;
ALTER TABLE ctmarket.orders DROP CONSTRAINT orders_one_thing;
ALTER TABLE ctmarket.orders DROP COLUMN campaign_id;
ALTER TABLE ctmarket.orders ALTER COLUMN plan_id SET NOT NULL;
ALTER TABLE ctmarket.oauth_states DROP COLUMN platform;
ALTER TABLE ctmarket.posts DROP COLUMN api_id;
ALTER TABLE ctmarket.participations DROP COLUMN auto_post_at;
ALTER TABLE ctmarket.videos DROP COLUMN rights_confirmed_at, DROP COLUMN ai_content;
COMMIT;
