-- Notes staff keep about a customer while helping them. Removed with the customer's data.
CREATE TABLE ai.support_notes (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid NOT NULL REFERENCES ai.users(id),
    author_id  uuid NOT NULL REFERENCES ai.users(id),
    body       text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_notes_user ON ai.support_notes (user_id, created_at DESC);
CREATE INDEX audit_logs_action ON ai.audit_logs (action, id DESC);
