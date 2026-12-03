-- Channel research: tracked channels with saved snapshots, niche phrases with scan results, and the daily YouTube quota.
-- Run after 010. Public YouTube data only; nothing here is a creator's private data.
BEGIN;
CREATE TABLE brand.media_research_channels (
    id SERIAL PRIMARY KEY,
    youtube_id VARCHAR(30) NOT NULL UNIQUE,
    title VARCHAR(200) NOT NULL,
    handle VARCHAR(100),
    country VARCHAR(5),
    niche VARCHAR(20) NOT NULL DEFAULT 'other',
    added_by VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE brand.media_research_snapshots (
    id SERIAL PRIMARY KEY,
    channel_id INTEGER NOT NULL REFERENCES brand.media_research_channels (id) ON DELETE CASCADE,
    taken_at TIMESTAMPTZ NOT NULL,
    subs BIGINT,
    views BIGINT NOT NULL,
    videos INTEGER NOT NULL,
    recent JSONB NOT NULL DEFAULT '[]',
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_snapshots_channel ON brand.media_research_snapshots (channel_id, taken_at DESC);
CREATE TABLE brand.media_research_niches (
    id SERIAL PRIMARY KEY,
    phrase VARCHAR(80) NOT NULL,
    language VARCHAR(5) NOT NULL DEFAULT 'en',
    region VARCHAR(2) NOT NULL DEFAULT 'US',
    active BOOLEAN NOT NULL DEFAULT TRUE,
    added_by VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    UNIQUE (phrase, language, region)
);
CREATE TABLE brand.media_research_scans (
    id SERIAL PRIMARY KEY,
    niche_id INTEGER NOT NULL REFERENCES brand.media_research_niches (id) ON DELETE CASCADE,
    scanned_at TIMESTAMPTZ NOT NULL,
    results INTEGER NOT NULL,
    median_views BIGINT NOT NULL,
    small_wins INTEGER NOT NULL,
    top JSONB NOT NULL DEFAULT '[]',
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_scans_niche ON brand.media_research_scans (niche_id, scanned_at DESC);
CREATE TABLE brand.media_research_quota (
    day DATE PRIMARY KEY,
    used INTEGER NOT NULL DEFAULT 0
);
COMMIT;
