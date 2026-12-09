-- Rank tracking: where a video or channel appears in YouTube search for a keyword, checked once a day. Run after 026.
-- rank is the 1-based position in the first 50 results, or NULL when it was not in them.
BEGIN;
CREATE TABLE brand.media_research_rank_tracks (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    q VARCHAR(80) NOT NULL,
    region VARCHAR(2) NOT NULL,
    language VARCHAR(5) NOT NULL,
    kind VARCHAR(7) NOT NULL CHECK (kind IN ('video', 'channel')),
    target_id VARCHAR(30) NOT NULL,
    target_label VARCHAR(200) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    -- Named explicitly: the generated name would be over Postgres's 63 characters, and the model must use the same name.
    CONSTRAINT media_research_rank_tracks_uniq UNIQUE (user_id, q, region, language, kind, target_id)
);
CREATE INDEX media_research_rank_tracks_user_id ON brand.media_research_rank_tracks (user_id);
CREATE TABLE brand.media_research_rank_checks (
    id SERIAL PRIMARY KEY,
    track_id INTEGER NOT NULL REFERENCES brand.media_research_rank_tracks (id) ON DELETE CASCADE,
    day DATE NOT NULL,
    rank INTEGER CHECK (rank IS NULL OR rank BETWEEN 1 AND 50),
    checked_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT media_research_rank_checks_track_id_day UNIQUE (track_id, day)
);
COMMIT;
