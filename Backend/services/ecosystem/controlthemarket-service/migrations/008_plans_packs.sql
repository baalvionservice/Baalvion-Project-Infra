-- Credit packs next to monthly plans, and a first-month bonus.
--   monthly: credits arrive every paid month; bonus_credits are added once, on the first paid month.
--   pack:    a one-time top-up for a company on a monthly plan; credits is what the company receives
--            in total, and bonus_credits is the free part of it, shown on the pricing page.
BEGIN;
ALTER TABLE ctmarket.plans
  ADD COLUMN kind text NOT NULL DEFAULT 'monthly' CHECK (kind IN ('monthly','pack')),
  ADD COLUMN bonus_credits int NOT NULL DEFAULT 0 CHECK (bonus_credits >= 0);
COMMIT;
