-- One-time plan payments through PayU or Cashfree. Run after 037.
BEGIN;
CREATE TABLE brand.media_research_pass_orders (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    provider VARCHAR(20) NOT NULL,
    plan_id VARCHAR(20) NOT NULL,
    "interval" VARCHAR(5) NOT NULL,
    currency VARCHAR(3) NOT NULL,
    amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
    price_id INTEGER,
    gateway_id VARCHAR(80) UNIQUE,
    provider_ref VARCHAR(80),
    status VARCHAR(10) NOT NULL CHECK (status IN ('created', 'paid', 'failed', 'review')),
    paid_at TIMESTAMPTZ,
    period_end TIMESTAMPTZ,
    note VARCHAR(200),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_pass_orders_user ON brand.media_research_pass_orders (user_id, created_at);
CREATE INDEX media_research_pass_orders_open ON brand.media_research_pass_orders (status, created_at);
COMMIT;
