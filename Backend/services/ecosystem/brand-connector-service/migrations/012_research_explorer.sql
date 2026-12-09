-- Keyword explorer and trending results, kept for a day so the same question does not spend YouTube's allowance twice.
-- Run after 011. Public YouTube data is refreshed or deleted within 30 days (the service purges older rows).
BEGIN;
CREATE TABLE brand.media_research_explores (
    id SERIAL PRIMARY KEY,
    kind VARCHAR(10) NOT NULL,
    q VARCHAR(100) NOT NULL,
    language VARCHAR(5) NOT NULL,
    region VARCHAR(2) NOT NULL,
    explored_at TIMESTAMPTZ NOT NULL,
    score INTEGER,
    result JSONB NOT NULL,
    created_by VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_explores_lookup ON brand.media_research_explores (kind, q, region, language, explored_at DESC);
COMMIT;
