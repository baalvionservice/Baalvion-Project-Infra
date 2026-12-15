BEGIN;
DELETE FROM ctmarket.plans WHERE kind = 'pack' AND NOT EXISTS (SELECT 1 FROM ctmarket.orders o WHERE o.plan_id = plans.id);
ALTER TABLE ctmarket.plans DROP COLUMN IF EXISTS bonus_credits, DROP COLUMN IF EXISTS kind;
COMMIT;
