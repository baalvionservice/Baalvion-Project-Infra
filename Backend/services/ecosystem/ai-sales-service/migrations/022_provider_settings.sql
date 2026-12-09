-- Keys and switches for outside services, entered by Baalvion staff in the owner panel.
-- Every value is stored encrypted. Nothing here belongs to a customer's workspace.
CREATE TABLE provider_settings (
  name       TEXT PRIMARY KEY CHECK (name ~ '^[A-Z][A-Z0-9_]{2,60}$'),
  value      TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE provider_setting_changes (
  id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name   TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('set','removed')),
  actor  TEXT NOT NULL,
  at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE provider_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE provider_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY key_office ON provider_settings
  USING (current_setting('app.key_office', true) = 'on')
  WITH CHECK (current_setting('app.key_office', true) = 'on');

ALTER TABLE provider_setting_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE provider_setting_changes FORCE ROW LEVEL SECURITY;
CREATE POLICY key_office ON provider_setting_changes
  USING (current_setting('app.key_office', true) = 'on')
  WITH CHECK (current_setting('app.key_office', true) = 'on');
