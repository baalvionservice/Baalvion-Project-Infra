ALTER TABLE ai.uploads ADD COLUMN kind text NOT NULL DEFAULT 'image' CHECK (kind IN ('image', 'audio', 'video'));
ALTER TABLE ai.uploads ADD COLUMN width integer;
ALTER TABLE ai.uploads ADD COLUMN height integer;
ALTER TABLE ai.uploads ADD COLUMN original_name text;
ALTER TABLE ai.uploads ALTER COLUMN kind DROP DEFAULT;
