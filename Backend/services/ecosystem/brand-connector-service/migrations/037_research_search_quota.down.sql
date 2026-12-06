BEGIN;
ALTER TABLE brand.media_research_quota DROP COLUMN IF EXISTS searches;
ALTER TABLE brand.media_research_quota DROP COLUMN IF EXISTS public_searches;
COMMIT;
