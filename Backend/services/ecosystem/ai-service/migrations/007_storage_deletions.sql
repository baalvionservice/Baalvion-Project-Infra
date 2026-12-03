-- Files to delete from object storage after an erasure commits. Storage cannot join the database
-- transaction, so deletions are queued here and drained by the worker until each one succeeds.
CREATE TABLE ai.storage_deletions (
    storage_key text PRIMARY KEY,
    attempts    integer NOT NULL DEFAULT 0,
    last_error  text,
    created_at  timestamptz NOT NULL DEFAULT now()
);
