-- Abuse controls: an event log, signup signals and review flags. Addresses are never stored, only a
-- keyed one-way hash, and the signals are purged after a short time (see service/retention.js).

CREATE TABLE ai.abuse_events (
    id         bigserial PRIMARY KEY,
    user_id    uuid REFERENCES ai.users(id) ON DELETE SET NULL,
    kind       text NOT NULL,
    severity   text NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warn', 'block')),
    detail     jsonb NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX abuse_events_recent ON ai.abuse_events (created_at DESC);
CREATE INDEX abuse_events_user ON ai.abuse_events (user_id, created_at DESC);
CREATE INDEX abuse_events_kind ON ai.abuse_events (kind, created_at DESC);

-- One row per new account: which keyed address hash it first appeared from.
CREATE TABLE ai.signup_signals (
    user_id    uuid PRIMARY KEY REFERENCES ai.users(id) ON DELETE CASCADE,
    ip_hash    text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX signup_signals_ip ON ai.signup_signals (ip_hash, created_at DESC);

-- Something for staff to look at. 'free_grant_hold' also pauses the free monthly credits.
CREATE TABLE ai.abuse_flags (
    id          bigserial PRIMARY KEY,
    user_id     uuid NOT NULL REFERENCES ai.users(id) ON DELETE CASCADE,
    kind        text NOT NULL CHECK (kind IN ('review', 'free_grant_hold')),
    status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'released', 'dismissed', 'suspended')),
    reason      text NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    resolved_at timestamptz,
    resolved_by uuid REFERENCES ai.users(id) ON DELETE SET NULL,
    resolution  text
);
CREATE UNIQUE INDEX abuse_flags_one_open ON ai.abuse_flags (user_id, kind) WHERE status = 'open';
CREATE INDEX abuse_flags_status ON ai.abuse_flags (status, created_at DESC);
