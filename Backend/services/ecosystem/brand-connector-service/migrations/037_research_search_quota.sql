-- YouTube counts searches (search.list) in their own daily allowance, so they get their own counters.
-- Run after 035. (036 belongs to creator payout accounts.)
BEGIN;
ALTER TABLE brand.media_research_quota ADD COLUMN IF NOT EXISTS searches INTEGER NOT NULL DEFAULT 0;
ALTER TABLE brand.media_research_quota ADD COLUMN IF NOT EXISTS public_searches INTEGER NOT NULL DEFAULT 0;
COMMIT;
