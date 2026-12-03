-- Waiting list for research.baalvion.com: a new account applies with its social profiles and staff approve it. Run after 030.
BEGIN;
CREATE TABLE brand.media_research_access (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL UNIQUE,
    email VARCHAR(254),
    name VARCHAR(120),
    country VARCHAR(2),
    niche VARCHAR(60),
    about VARCHAR(1000),
    socials JSONB NOT NULL DEFAULT '[]',
    total_followers BIGINT NOT NULL DEFAULT 0,
    status VARCHAR(10) NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'approved', 'declined')),
    staff_note VARCHAR(500),
    decided_by VARCHAR(64),
    decided_at TIMESTAMPTZ,
    submitted_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_access_status ON brand.media_research_access (status, submitted_at);
-- People who were already using the product keep their access.
INSERT INTO brand.media_research_access (user_id, status, staff_note, submitted_at, created_at, updated_at)
SELECT u.user_id, 'approved', 'Had an account before the waiting list', now(), now(), now() FROM (
    SELECT user_id FROM brand.media_research_saved
    UNION SELECT user_id FROM brand.media_research_user_tracks
    UNION SELECT user_id FROM brand.media_research_connections
    UNION SELECT user_id FROM brand.media_research_subscriptions
    UNION SELECT user_id FROM brand.media_research_grants
    UNION SELECT user_id FROM brand.media_research_trial_claims
    UNION SELECT user_id FROM brand.media_research_profiles
) u WHERE u.user_id IS NOT NULL;
COMMIT;
