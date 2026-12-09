-- Connecting social accounts, publishing to them and reading their figures. Every platform starts
-- switched off: it may serve customers only once its app keys are saved and the platform's
-- approval is recorded.
CREATE TABLE ai.social_platforms (
    platform      text PRIMARY KEY,
    enabled       boolean NOT NULL DEFAULT false,
    allow_testing boolean NOT NULL DEFAULT false,
    approval_note text,
    updated_by    uuid REFERENCES ai.users(id),
    updated_at    timestamptz NOT NULL DEFAULT now()
);
INSERT INTO ai.social_platforms (platform) VALUES ('instagram'), ('facebook'), ('youtube'), ('tiktok'), ('linkedin'), ('x'), ('pinterest');

CREATE TABLE ai.social_credentials (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    platform   text NOT NULL REFERENCES ai.social_platforms(platform),
    name       text NOT NULL CHECK (name IN ('client_id', 'client_secret')),
    ciphertext text NOT NULL,
    last4      text NOT NULL,
    created_by uuid REFERENCES ai.users(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    revoked_at timestamptz
);
CREATE UNIQUE INDEX social_credentials_live ON ai.social_credentials (platform, name) WHERE revoked_at IS NULL;

-- One sign-in attempt. Only the hash of the state value is kept, and it works once.
CREATE TABLE ai.social_oauth_states (
    state_hash      text PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES ai.organizations(id) ON DELETE CASCADE,
    user_id         uuid NOT NULL REFERENCES ai.users(id),
    platform        text NOT NULL REFERENCES ai.social_platforms(platform),
    verifier        text,
    expires_at      timestamptz NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ai.social_connections (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid NOT NULL REFERENCES ai.organizations(id),
    profile_id      uuid NOT NULL UNIQUE REFERENCES ai.social_profiles(id) ON DELETE CASCADE,
    platform        text NOT NULL REFERENCES ai.social_platforms(platform),
    external_id     text NOT NULL,
    access_ciphertext  text NOT NULL,
    refresh_ciphertext text,
    expires_at         timestamptz,
    refresh_expires_at timestamptz,
    scopes          text,
    status          text NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'needs_reconnect')),
    last_error      text,
    connected_by    uuid NOT NULL REFERENCES ai.users(id),
    connected_at    timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (organization_id, platform, external_id)
);

ALTER TABLE ai.post_targets DROP CONSTRAINT post_targets_status_check;
ALTER TABLE ai.post_targets
    ADD CONSTRAINT post_targets_status_check CHECK (status IN ('pending', 'due', 'publishing', 'published', 'failed')),
    -- Per-platform choices the platform insists the person makes, such as who may see it.
    ADD COLUMN options         jsonb NOT NULL DEFAULT '{}',
    ADD COLUMN external_id     text,
    ADD COLUMN external_state  jsonb,
    ADD COLUMN attempts        integer NOT NULL DEFAULT 0,
    ADD COLUMN next_attempt_at timestamptz,
    ADD COLUMN note            text,
    -- Set just before the call that makes a post public, so a worker that dies never sends it twice.
    ADD COLUMN committed_at    timestamptz;
CREATE INDEX post_targets_publishing ON ai.post_targets (next_attempt_at) WHERE status = 'publishing';
CREATE INDEX post_targets_published ON ai.post_targets (published_at) WHERE status = 'published' AND external_id IS NOT NULL;

CREATE TABLE ai.publish_events (
    id              bigserial PRIMARY KEY,
    target_id       uuid NOT NULL REFERENCES ai.post_targets(id) ON DELETE CASCADE,
    organization_id uuid NOT NULL REFERENCES ai.organizations(id) ON DELETE CASCADE,
    platform        text NOT NULL,
    outcome         text NOT NULL CHECK (outcome IN ('published', 'failed', 'retry', 'processing', 'manual')),
    detail          text,
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX publish_events_recent ON ai.publish_events (created_at DESC);

-- Figures as the platform gave them. A null means the platform did not give that figure.
CREATE TABLE ai.post_metrics (
    target_id  uuid NOT NULL REFERENCES ai.post_targets(id) ON DELETE CASCADE,
    day        date NOT NULL,
    views      bigint,
    reach      bigint,
    likes      bigint,
    comments   bigint,
    shares     bigint,
    saves      bigint,
    clicks     bigint,
    fetched_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (target_id, day)
);

CREATE TABLE ai.follower_snapshots (
    connection_id uuid NOT NULL REFERENCES ai.social_connections(id) ON DELETE CASCADE,
    day           date NOT NULL,
    followers     bigint NOT NULL,
    PRIMARY KEY (connection_id, day)
);
