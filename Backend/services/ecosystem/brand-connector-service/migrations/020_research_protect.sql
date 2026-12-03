-- Content risk reports, rights records and a self-reported policy log. Run after 019.
BEGIN;
CREATE TABLE brand.media_research_risk_reports (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    project VARCHAR(120),
    title VARCHAR(200) NOT NULL,
    words INTEGER NOT NULL DEFAULT 0,
    fingerprint JSONB,
    result JSONB NOT NULL,
    attention VARCHAR(20) NOT NULL,
    policy_version VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_risk_reports_user ON brand.media_research_risk_reports (user_id, created_at DESC);
CREATE TABLE brand.media_research_rights (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    project VARCHAR(120),
    kind VARCHAR(12) NOT NULL,
    title VARCHAR(200) NOT NULL,
    source VARCHAR(200),
    license VARCHAR(120),
    license_url VARCHAR(400),
    proof VARCHAR(1000),
    expires_on DATE,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_rights_user ON brand.media_research_rights (user_id, project);
CREATE TABLE brand.media_research_policy_events (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    kind VARCHAR(16) NOT NULL,
    happened_on DATE NOT NULL,
    video VARCHAR(200),
    status VARCHAR(16) NOT NULL DEFAULT 'open',
    notes VARCHAR(1000),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_policy_events_user ON brand.media_research_policy_events (user_id, happened_on DESC);
COMMIT;
