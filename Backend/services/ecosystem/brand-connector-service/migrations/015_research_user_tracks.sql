-- Customers tracking channels. The channels and their snapshots are shared, so ten people tracking one channel cost one set of YouTube lookups.
-- Run after 014.
BEGIN;
CREATE TABLE brand.media_research_user_tracks (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    channel_id INTEGER NOT NULL REFERENCES brand.media_research_channels (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    UNIQUE (user_id, channel_id)
);
CREATE INDEX media_research_user_tracks_user ON brand.media_research_user_tracks (user_id);
COMMIT;
