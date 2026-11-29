-- Uploads become managed files: where they came from, when they expire, what was checked.
ALTER TABLE ai.uploads
    ADD COLUMN source            text NOT NULL DEFAULT 'web' CHECK (source IN ('web', 'api', 'generated')),
    ADD COLUMN title             text,
    ADD COLUMN expires_at        timestamptz,
    ADD COLUMN deleted_at        timestamptz,
    ADD COLUMN scan_status       text NOT NULL DEFAULT 'not_scanned' CHECK (scan_status IN ('not_scanned', 'clean', 'error')),
    ADD COLUMN metadata_stripped boolean NOT NULL DEFAULT false;
CREATE INDEX uploads_expiry ON ai.uploads (expires_at) WHERE expires_at IS NOT NULL AND deleted_at IS NULL;

-- Files staff removed. The same bytes cannot be uploaded again.
CREATE TABLE ai.blocked_hashes (
    sha256     text PRIMARY KEY,
    reason     text NOT NULL,
    blocked_by uuid REFERENCES ai.users(id),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ai.content_reports (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id uuid NOT NULL REFERENCES ai.users(id),
    target_type text NOT NULL CHECK (target_type IN ('output', 'upload')),
    target_id   uuid NOT NULL,
    reason      text NOT NULL,
    status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'removed', 'dismissed')),
    resolved_by uuid REFERENCES ai.users(id),
    resolved_at timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (reporter_id, target_type, target_id)
);
CREATE INDEX content_reports_open ON ai.content_reports (created_at) WHERE status = 'open';
