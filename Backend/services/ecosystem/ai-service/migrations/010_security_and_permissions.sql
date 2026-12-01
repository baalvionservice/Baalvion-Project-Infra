-- Security review 2026-11-29 (SECURITY_REVIEW.md). Additive only.

-- Internal testing spends money at the provider, so it is a permission of its own, off until
-- an admin turns it on. Separate from permission to serve customers.
ALTER TABLE ai.providers ADD COLUMN allow_testing boolean NOT NULL DEFAULT false;

-- Every grant and withdrawal, per channel, with the written basis and its limits. The columns on
-- ai.providers hold only the current switch; this is the record that is never rewritten.
CREATE TABLE ai.provider_authorizations (
    id           bigserial PRIMARY KEY,
    provider_id  text NOT NULL REFERENCES ai.providers(id),
    channel      text NOT NULL CHECK (channel IN ('testing', 'app', 'api')),
    granted      boolean NOT NULL,
    note         text,
    restrictions text,
    recorded_by  uuid REFERENCES ai.users(id),
    created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX provider_authorizations_provider ON ai.provider_authorizations (provider_id, id DESC);
CREATE TRIGGER provider_authorizations_append_only BEFORE UPDATE OR DELETE ON ai.provider_authorizations
    FOR EACH ROW EXECUTE FUNCTION ai.forbid_mutation();

-- Carry over anything already switched on, with the note it was switched on with.
INSERT INTO ai.provider_authorizations (provider_id, channel, granted, note, recorded_by, created_at)
    SELECT id, 'app', true, permission_note, permission_by, COALESCE(permission_at, now()) FROM ai.providers WHERE allow_app
    UNION ALL
    SELECT id, 'api', true, permission_note, permission_by, COALESCE(permission_at, now()) FROM ai.providers WHERE allow_api;

-- Written only when someone erases their data: a keyed one-way fingerprint of the sign-in and
-- the one-per-person grants it had already taken, so signing in again cannot take them twice.
-- Dropped once the grant can no longer be claimed.
CREATE TABLE ai.grant_markers (
    subject_hash text NOT NULL,
    grant_ref    text NOT NULL,
    expires_at   timestamptz NOT NULL,
    PRIMARY KEY (subject_hash, grant_ref)
);
CREATE INDEX grant_markers_expiry ON ai.grant_markers (expires_at);
