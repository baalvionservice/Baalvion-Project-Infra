-- A creator's own YouTube channel, connected through Google. Refresh tokens are stored encrypted (AES-256-GCM); daily numbers are the channel's own analytics.
-- Run after 015.
BEGIN;
CREATE TABLE brand.media_research_connections (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    youtube_channel_id VARCHAR(30) NOT NULL,
    title VARCHAR(200) NOT NULL,
    token_enc TEXT NOT NULL,
    scopes VARCHAR(600) NOT NULL DEFAULT '',
    monetary BOOLEAN NOT NULL DEFAULT FALSE,
    last_synced_at TIMESTAMPTZ,
    last_sync_note VARCHAR(300),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    UNIQUE (user_id, youtube_channel_id)
);
CREATE INDEX media_research_connections_user ON brand.media_research_connections (user_id);
CREATE TABLE brand.media_research_connection_days (
    id SERIAL PRIMARY KEY,
    connection_id INTEGER NOT NULL REFERENCES brand.media_research_connections (id) ON DELETE CASCADE,
    day DATE NOT NULL,
    views BIGINT NOT NULL DEFAULT 0,
    watch_minutes BIGINT NOT NULL DEFAULT 0,
    subs_gained INTEGER NOT NULL DEFAULT 0,
    subs_lost INTEGER NOT NULL DEFAULT 0,
    revenue NUMERIC(12, 2),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    UNIQUE (connection_id, day)
);
COMMIT;
