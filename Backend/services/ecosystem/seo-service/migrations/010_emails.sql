-- Emails waiting to be handed to the central notification service. The key makes each one happen once.
CREATE TABLE emails (
    id            bigserial PRIMARY KEY,
    workspace_id  uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
    recipient     text NOT NULL,
    kind          text NOT NULL,
    key           text NOT NULL UNIQUE,
    subject       text NOT NULL,
    html          text NOT NULL,
    attempts      integer NOT NULL DEFAULT 0,
    not_before    timestamptz NOT NULL DEFAULT now(),
    sent_at       timestamptz,
    created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX emails_waiting ON emails (not_before) WHERE sent_at IS NULL;
-- No grant to the tenant role: customers neither read nor write the queue.

ALTER TABLE members ADD COLUMN email_alerts boolean NOT NULL DEFAULT true;
ALTER TABLE members ADD COLUMN email_monthly boolean NOT NULL DEFAULT true;
