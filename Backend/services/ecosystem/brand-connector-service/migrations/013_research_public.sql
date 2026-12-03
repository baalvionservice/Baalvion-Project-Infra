-- Public research website: a separate daily share of YouTube's allowance for visitors, and the paid-plan waitlist.
-- Run after 012.
BEGIN;
ALTER TABLE brand.media_research_quota ADD COLUMN public_used INTEGER NOT NULL DEFAULT 0;
CREATE TABLE brand.media_research_waitlist (
    id SERIAL PRIMARY KEY,
    email VARCHAR(254) NOT NULL UNIQUE,
    plan VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
COMMIT;
