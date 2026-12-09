-- Pitch material sent with a help request: the founder's own description of the business, the
-- plan for the money, and private files (pitch deck, documents, a short video).
--
-- Files are private to the team. They live on a server volume outside the web root and are only
-- served through short-lived signed links handed to admins. A file is uploaded first (staged,
-- request_id NULL) and attached when the request is submitted; unattached uploads are deleted
-- after a day, and attached ones 12 months after the request unless it is still open.
SET search_path TO insiders, public;

ALTER TABLE help_requests
  ADD COLUMN IF NOT EXISTS video_url            TEXT,
  ADD COLUMN IF NOT EXISTS business_summary     TEXT,
  ADD COLUMN IF NOT EXISTS use_of_funds         TEXT,
  ADD COLUMN IF NOT EXISTS traction             TEXT,
  ADD COLUMN IF NOT EXISTS registration_details TEXT;

CREATE TABLE IF NOT EXISTS help_request_files (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id    UUID REFERENCES help_requests(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL CHECK (kind IN ('document', 'video')),
  original_name TEXT NOT NULL,
  stored_path   TEXT NOT NULL,
  mime          TEXT NOT NULL,
  size_bytes    BIGINT NOT NULL,
  sha256        TEXT NOT NULL,
  ip_hash       TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS help_request_files_request_idx ON help_request_files (request_id);
CREATE INDEX IF NOT EXISTS help_request_files_staged_idx ON help_request_files (created_at) WHERE request_id IS NULL;
CREATE INDEX IF NOT EXISTS help_request_files_ip_idx ON help_request_files (ip_hash, created_at DESC);

DROP TRIGGER IF EXISTS help_request_files_updated_at ON help_request_files;
CREATE TRIGGER help_request_files_updated_at BEFORE UPDATE ON help_request_files FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
