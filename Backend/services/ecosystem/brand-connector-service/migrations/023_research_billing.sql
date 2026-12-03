-- Plan catalog, per-currency prices, payment history and richer subscriptions for research billing. Run after 022.
-- Prices are NOT seeded: staff set them. A plan with no price cannot be bought.
BEGIN;
CREATE TABLE brand.media_research_plans (
    id VARCHAR(20) PRIMARY KEY,
    name VARCHAR(40) NOT NULL,
    rank INTEGER NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    highlights JSONB NOT NULL DEFAULT '[]',
    limits JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
-- Starting limits only; staff can change every number. creator and agency keep their ids so current subscribers are unaffected.
INSERT INTO brand.media_research_plans (id, name, rank, active, highlights, limits, created_at, updated_at) VALUES
 ('starter', 'Starter', 1, TRUE, '[]', '{"saved":100,"tracked":10,"connect":2,"aiCredits":200,"freshPerHour":40,"riskChecks":40,"workspaces":2,"seats":1,"plannerItems":800,"businessDeals":60}', now(), now()),
 ('creator', 'Creator Pro', 2, TRUE, '[]', '{"saved":200,"tracked":20,"connect":3,"aiCredits":500,"freshPerHour":60,"riskChecks":100,"workspaces":3,"seats":3,"plannerItems":2000,"businessDeals":200}', now(), now()),
 ('premium', 'Creator Premium', 3, TRUE, '[]', '{"saved":500,"tracked":50,"connect":5,"aiCredits":1500,"freshPerHour":100,"riskChecks":250,"workspaces":5,"seats":5,"plannerItems":8000,"businessDeals":800}', now(), now()),
 ('agency', 'Agency', 4, TRUE, '[]', '{"saved":1000,"tracked":100,"connect":10,"aiCredits":3000,"freshPerHour":200,"riskChecks":500,"workspaces":10,"seats":15,"plannerItems":20000,"businessDeals":2000}', now(), now());

CREATE TABLE brand.media_research_plan_prices (
    id SERIAL PRIMARY KEY,
    plan_id VARCHAR(20) NOT NULL REFERENCES brand.media_research_plans(id),
    "interval" VARCHAR(5) NOT NULL CHECK ("interval" IN ('month', 'year')),
    currency CHAR(3) NOT NULL,
    amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
    provider_plan_id VARCHAR(80),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    UNIQUE (plan_id, "interval", currency)
);

ALTER TABLE brand.media_research_subscriptions
    ADD COLUMN "interval" VARCHAR(5),
    ADD COLUMN currency CHAR(3),
    ADD COLUMN amount_minor INTEGER,
    ADD COLUMN price_id INTEGER,
    ADD COLUMN cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN pending_plan VARCHAR(20),
    ADD COLUMN pending_price_id INTEGER,
    ADD COLUMN coupon_id INTEGER,
    ADD COLUMN last_failed_at TIMESTAMPTZ,
    ADD COLUMN failure_reason VARCHAR(200);

CREATE TABLE brand.media_research_subscription_payments (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    provider_payment_id VARCHAR(80) NOT NULL UNIQUE,
    provider_ref VARCHAR(80),
    invoice_ref VARCHAR(80),
    status VARCHAR(12) NOT NULL,
    amount_minor BIGINT NOT NULL,
    currency CHAR(3) NOT NULL,
    plan VARCHAR(20),
    "interval" VARCHAR(5),
    failure_reason VARCHAR(200),
    occurred_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_subscription_payments_user ON brand.media_research_subscription_payments (user_id, occurred_at DESC);

-- A percent or fixed coupon applies at checkout through a Razorpay Offer that staff create in the Razorpay dashboard and paste here.
ALTER TABLE brand.media_research_coupons ADD COLUMN provider_offer_id VARCHAR(80);
COMMIT;
