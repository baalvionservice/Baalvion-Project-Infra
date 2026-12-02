-- Every AI call made for a research user: what it was, what it used, what it cost, and what was charged in credits.
-- Run after 016.
BEGIN;
CREATE TABLE brand.media_research_ai_usage (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    feature VARCHAR(20) NOT NULL,
    model VARCHAR(60) NOT NULL,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    cost_usd NUMERIC(10, 5),
    credits INTEGER NOT NULL DEFAULT 0,
    ok BOOLEAN NOT NULL,
    note VARCHAR(200),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_ai_usage_user ON brand.media_research_ai_usage (user_id, created_at DESC);
COMMIT;
