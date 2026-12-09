-- Saved keywords for signed-in research users, with a history of each check so change over time can be shown.
-- user_id is the identity service's user id. Run after 013.
BEGIN;
CREATE TABLE brand.media_research_saved (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    q VARCHAR(80) NOT NULL,
    region VARCHAR(2) NOT NULL,
    language VARCHAR(5) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    UNIQUE (user_id, q, region, language)
);
CREATE INDEX media_research_saved_user ON brand.media_research_saved (user_id);
CREATE TABLE brand.media_research_saved_checks (
    id SERIAL PRIMARY KEY,
    saved_id INTEGER NOT NULL REFERENCES brand.media_research_saved (id) ON DELETE CASCADE,
    checked_at TIMESTAMPTZ NOT NULL,
    score INTEGER NOT NULL,
    small_wins INTEGER NOT NULL,
    median_views BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_saved_checks_saved ON brand.media_research_saved_checks (saved_id, checked_at DESC);
COMMIT;
