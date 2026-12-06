-- Requests for help finding investors.
--
-- Anyone can ask, without an account: "help me find investors" from the directory, or "introduce
-- me" from an investor's page. Each request is a lead for a person on the team to answer; nothing
-- here is published, and no investor is contacted automatically.
SET search_path TO insiders, public;

CREATE TABLE IF NOT EXISTS help_requests (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind          TEXT NOT NULL CHECK (kind IN ('find_investors', 'intro')),
  investor_id   UUID REFERENCES investors(id) ON DELETE SET NULL,
  investor_name TEXT,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL,
  phone         TEXT,
  company       TEXT,
  website       TEXT,
  country       TEXT,
  sector        TEXT,
  stage         TEXT,
  amount_usd    NUMERIC(16, 0),
  message       TEXT,
  status        TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'closed')),
  team_note     TEXT,
  handled_by    UUID,
  handled_at    TIMESTAMPTZ,
  ip_hash       TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS help_requests_status_idx ON help_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS help_requests_ip_idx ON help_requests (ip_hash, created_at DESC);

DROP TRIGGER IF EXISTS help_requests_updated_at ON help_requests;
CREATE TRIGGER help_requests_updated_at BEFORE UPDATE ON help_requests FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
