-- Staff are added by email. The invitation becomes a staff row when that person signs in with the
-- same, verified, address. Roll back with 006_staff_invites.down.sql.
BEGIN;
CREATE TABLE ctmarket.staff_invites (
  email text PRIMARY KEY CHECK (email = lower(email)),
  name text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin','campaign_manager','moderator','finance')),
  invited_by text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
