-- Countries for research.baalvion.com: where signed-in people are (two letters only, no addresses) and whether a payment
-- came from a card issued outside India. Run after 034.
BEGIN;
CREATE TABLE brand.media_research_user_regions (
    user_id VARCHAR(64) PRIMARY KEY,
    country VARCHAR(2) NOT NULL,
    first_seen_at TIMESTAMPTZ NOT NULL,
    last_seen_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_user_regions_country ON brand.media_research_user_regions (country);
ALTER TABLE brand.media_research_subscription_payments ADD COLUMN international BOOLEAN;
COMMIT;
