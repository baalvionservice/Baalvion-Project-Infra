BEGIN;
ALTER TABLE brand.media_documents ADD COLUMN scan VARCHAR(20) NOT NULL DEFAULT 'not_scanned';
COMMIT;
