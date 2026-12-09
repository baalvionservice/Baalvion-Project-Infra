-- Read-only share links for the dashboard, and in-app feedback. Only a hash of a share token is stored. Run after 025.
BEGIN;
CREATE TABLE brand.media_research_shares (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    token_hash CHAR(64) NOT NULL UNIQUE,
    label VARCHAR(60) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    views INTEGER NOT NULL DEFAULT 0,
    last_viewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_shares_user ON brand.media_research_shares (user_id);
CREATE TABLE brand.media_research_feedback (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    message VARCHAR(1000) NOT NULL,
    page VARCHAR(120),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_feedback_created ON brand.media_research_feedback (created_at DESC);
COMMIT;
