-- Regional staff teams and announcements to creators. Run after 033.
BEGIN;

-- A regional team covers a set of countries; its members look after the creators from those countries.
CREATE TABLE IF NOT EXISTS brand.media_teams (
    id SERIAL PRIMARY KEY,
    name VARCHAR(80) NOT NULL UNIQUE,
    countries VARCHAR(2)[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS brand.media_team_members (
    team_id INTEGER NOT NULL REFERENCES brand.media_teams (id) ON DELETE CASCADE,
    user_id VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (team_id, user_id)
);
CREATE INDEX IF NOT EXISTS media_team_members_user ON brand.media_team_members (user_id);

-- One message to many creators. Written by one person, approved by another, then shown in each
-- matching creator's studio and, if chosen, emailed. The audience is fixed when it is approved.
CREATE TABLE IF NOT EXISTS brand.media_announcements (
    id SERIAL PRIMARY KEY,
    subject VARCHAR(160) NOT NULL,
    body VARCHAR(5000) NOT NULL,
    send_email BOOLEAN NOT NULL DEFAULT false,
    statuses VARCHAR(20)[] NOT NULL DEFAULT '{active}',
    countries VARCHAR(2)[] NOT NULL DEFAULT '{}',
    relationship VARCHAR(20),
    team_id INTEGER REFERENCES brand.media_teams (id) ON DELETE SET NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'cancelled')),
    created_by VARCHAR(64) NOT NULL,
    -- The last person who changed the draft. Neither the writer nor the last editor may approve sending.
    edited_by VARCHAR(64),
    approved_by VARCHAR(64),
    sent_at TIMESTAMPTZ,
    audience_count INTEGER,
    emails_queued INTEGER,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS media_announcements_status ON brand.media_announcements (status, sent_at DESC);

-- Creators may turn off announcement emails; they still see announcements in their studio.
ALTER TABLE brand.media_creators ADD COLUMN IF NOT EXISTS announcement_emails BOOLEAN NOT NULL DEFAULT true;
-- Emails from one announcement are linked to it, so staff can see how many went out.
ALTER TABLE brand.media_outbox ADD COLUMN IF NOT EXISTS announcement_id INTEGER;
-- Announcements are longer than notices. Widening a VARCHAR does not rewrite the table.
ALTER TABLE brand.media_outbox ALTER COLUMN body TYPE VARCHAR(6000);
CREATE INDEX IF NOT EXISTS media_outbox_announcement ON brand.media_outbox (announcement_id, status) WHERE announcement_id IS NOT NULL;
COMMIT;
