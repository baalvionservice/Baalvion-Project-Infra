-- Self-serve submissions, connected accounts on every platform, one-click publishing, campaign card payments.
BEGIN;
ALTER TABLE ctmarket.videos ADD COLUMN rights_confirmed_at timestamptz, ADD COLUMN ai_content boolean NOT NULL DEFAULT false;

-- A creator's permission to have approved videos of one campaign posted for them.
ALTER TABLE ctmarket.participations ADD COLUMN auto_post_at timestamptz;

CREATE TABLE ctmarket.connections (
  id bigserial PRIMARY KEY,
  creator_id text NOT NULL REFERENCES ctmarket.creators,
  platform text NOT NULL CHECK (platform IN ('instagram','youtube','facebook','tiktok')),
  external_id text NOT NULL,
  title text NOT NULL,
  tokens_encrypted text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (creator_id, platform),
  UNIQUE (platform, external_id)
);
INSERT INTO ctmarket.connections (creator_id, platform, external_id, title, tokens_encrypted)
  SELECT creator_id, 'youtube', channel_id, channel_title, tokens_encrypted FROM ctmarket.youtube_connections;
DROP TABLE ctmarket.youtube_connections;
ALTER TABLE ctmarket.oauth_states ADD COLUMN platform text NOT NULL DEFAULT 'youtube';

-- The id the platform's API knows a post by, which is not always the one in its link.
ALTER TABLE ctmarket.posts ADD COLUMN api_id text;

CREATE TABLE ctmarket.publish_jobs (
  id bigserial PRIMARY KEY,
  campaign_id bigint NOT NULL REFERENCES ctmarket.campaigns,
  creator_id text NOT NULL REFERENCES ctmarket.creators,
  platform text NOT NULL,
  version_id bigint NOT NULL REFERENCES ctmarket.versions,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','posting','done','failed')),
  error text,
  requested_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE UNIQUE INDEX publish_jobs_open ON ctmarket.publish_jobs (campaign_id, creator_id, platform) WHERE status IN ('queued','posting');
CREATE INDEX publish_jobs_queued ON ctmarket.publish_jobs (id) WHERE status='queued';

-- An order pays either for credits (a plan) or for a priced campaign.
ALTER TABLE ctmarket.orders ALTER COLUMN plan_id DROP NOT NULL;
ALTER TABLE ctmarket.orders ADD COLUMN campaign_id bigint REFERENCES ctmarket.campaigns;
ALTER TABLE ctmarket.orders ADD CONSTRAINT orders_one_thing CHECK ((plan_id IS NULL) <> (campaign_id IS NULL));
COMMIT;
