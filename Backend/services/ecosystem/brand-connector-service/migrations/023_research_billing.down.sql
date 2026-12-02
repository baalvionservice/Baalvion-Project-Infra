BEGIN;
ALTER TABLE brand.media_research_coupons DROP COLUMN provider_offer_id;
DROP TABLE brand.media_research_subscription_payments;
ALTER TABLE brand.media_research_subscriptions
    DROP COLUMN "interval", DROP COLUMN currency, DROP COLUMN amount_minor, DROP COLUMN price_id, DROP COLUMN cancel_at_period_end,
    DROP COLUMN pending_plan, DROP COLUMN pending_price_id, DROP COLUMN coupon_id, DROP COLUMN last_failed_at, DROP COLUMN failure_reason;
DROP TABLE brand.media_research_plan_prices;
DROP TABLE brand.media_research_plans;
COMMIT;
