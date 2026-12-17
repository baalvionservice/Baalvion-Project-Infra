BEGIN;
ALTER TABLE ctmarket.subscriptions DROP COLUMN IF EXISTS billing_interval;
ALTER TABLE ctmarket.plans DROP COLUMN IF EXISTS provider_plan_yearly_id;
COMMIT;
