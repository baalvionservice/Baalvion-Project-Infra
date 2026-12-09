-- Saved reports: a named list of widgets the person chose. Only the layout is stored, never copies of data. Run after 028.
BEGIN;
CREATE TABLE brand.media_research_reports (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    name VARCHAR(80) NOT NULL,
    template VARCHAR(30),
    widgets JSONB NOT NULL DEFAULT '[]',
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_reports_user ON brand.media_research_reports (user_id);
COMMIT;
