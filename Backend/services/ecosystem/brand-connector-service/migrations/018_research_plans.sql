-- Plans, suspensions and subscription events for research users. Run after 017.
BEGIN;
CREATE TABLE brand.media_research_subscriptions (
    user_id VARCHAR(64) PRIMARY KEY,
    plan VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL,
    provider VARCHAR(20) NOT NULL,
    provider_ref VARCHAR(80),
    current_period_end TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_subscriptions_ref ON brand.media_research_subscriptions (provider_ref);
CREATE TABLE brand.media_research_blocks (
    user_id VARCHAR(64) PRIMARY KEY,
    reason VARCHAR(300) NOT NULL,
    created_by VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE brand.media_research_billing_events (
    event_id VARCHAR(80) PRIMARY KEY,
    type VARCHAR(60) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
COMMIT;
