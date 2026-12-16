-- Yearly billing: a company can pay for twelve months at once, at a discount. The yearly price is worked out
-- from the monthly price (see CTM_YEARLY_DISCOUNT_PERCENT), so each plan only needs a second gateway plan id.
BEGIN;
ALTER TABLE ctmarket.plans ADD COLUMN provider_plan_yearly_id text;
ALTER TABLE ctmarket.subscriptions ADD COLUMN billing_interval text NOT NULL DEFAULT 'month' CHECK (billing_interval IN ('month','year'));
COMMIT;
