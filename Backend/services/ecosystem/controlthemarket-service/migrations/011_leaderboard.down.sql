BEGIN;
ALTER TABLE ctmarket.creators DROP COLUMN IF EXISTS on_leaderboard;
COMMIT;
