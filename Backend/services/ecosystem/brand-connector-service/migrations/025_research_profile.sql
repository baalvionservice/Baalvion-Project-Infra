-- The short "tell us about you" answers collected after sign-up. All optional, all editable. Run after 024.
BEGIN;
CREATE TABLE brand.media_research_profiles (
    user_id VARCHAR(64) PRIMARY KEY,
    role VARCHAR(16),
    experience VARCHAR(16),
    focuses JSONB NOT NULL DEFAULT '[]',
    channel_name VARCHAR(120),
    niche VARCHAR(60),
    country VARCHAR(2),
    about VARCHAR(500),
    onboarded_at TIMESTAMPTZ,
    skipped BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
COMMIT;
