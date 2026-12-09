-- So a stopped worker is noticed: nothing else fails loudly when it stops.
CREATE TABLE ai.worker_heartbeats (
    name    text PRIMARY KEY,
    seen_at timestamptz NOT NULL DEFAULT now()
);
