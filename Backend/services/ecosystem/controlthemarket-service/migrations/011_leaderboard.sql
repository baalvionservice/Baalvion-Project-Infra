-- A creator can choose to appear on the public leaderboard of verified views.
BEGIN;
ALTER TABLE ctmarket.creators ADD COLUMN on_leaderboard boolean NOT NULL DEFAULT false;
COMMIT;
