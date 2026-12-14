-- The look of each video version.
BEGIN;
ALTER TABLE ctmarket.versions ADD COLUMN style text NOT NULL DEFAULT 'classic';
COMMIT;
