-- Baalvion AI: accounts, credits, billing, generation, developer API, admin.
-- Identity stays in auth-service. users.platform_subject is the RS256 `sub`; no email,
-- password or phone column exists here.

CREATE TABLE ai.users (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    platform_subject text NOT NULL UNIQUE,
    status           text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED', 'DEACTIVATED')),
    display_name     text,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ai.user_roles (
    user_id    uuid NOT NULL REFERENCES ai.users(id),
    role       text NOT NULL CHECK (role IN ('admin', 'finance', 'support', 'moderator')),
    granted_by uuid REFERENCES ai.users(id),
    granted_at timestamptz NOT NULL DEFAULT now(),
    revoked_at timestamptz,
    revoked_by uuid REFERENCES ai.users(id)
);
CREATE UNIQUE INDEX user_roles_active ON ai.user_roles (user_id, role) WHERE revoked_at IS NULL;

CREATE TABLE ai.organizations (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name       text NOT NULL,
    owner_id   uuid NOT NULL REFERENCES ai.users(id),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ai.organization_members (
    organization_id uuid NOT NULL REFERENCES ai.organizations(id),
    user_id         uuid NOT NULL REFERENCES ai.users(id),
    role            text NOT NULL CHECK (role IN ('owner', 'admin', 'member')),
    created_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (organization_id, user_id)
);

-- Admin-editable configuration (credit basis, free grant, feature switches).
CREATE TABLE ai.settings (
    key        text PRIMARY KEY,
    value      jsonb NOT NULL,
    updated_by uuid REFERENCES ai.users(id),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Per-model switches over the code registry (registry/models.js). The registry owns what a
-- model accepts; this table owns whether it is offered and, optionally, its credit price.
CREATE TABLE ai.model_settings (
    model_id         text PRIMARY KEY,
    enabled          boolean,
    credits_override integer CHECK (credits_override IS NULL OR credits_override > 0),
    updated_by       uuid REFERENCES ai.users(id),
    updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ai.provider_settings (
    provider    text PRIMARY KEY,
    enabled     boolean NOT NULL DEFAULT true,
    max_inflight integer NOT NULL DEFAULT 20 CHECK (max_inflight > 0),
    updated_by  uuid REFERENCES ai.users(id),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- plans & billing

CREATE TABLE ai.plans (
    code             text PRIMARY KEY,
    name             text NOT NULL,
    price_minor      bigint NOT NULL CHECK (price_minor >= 0),
    currency         char(3) NOT NULL,
    billing_interval text NOT NULL CHECK (billing_interval IN ('month', 'year', 'none')),
    monthly_credits  integer NOT NULL CHECK (monthly_credits >= 0),
    features         jsonb NOT NULL DEFAULT '[]',
    razorpay_plan_id text,
    is_public        boolean NOT NULL DEFAULT true,
    active           boolean NOT NULL DEFAULT true,
    sort_order       integer NOT NULL DEFAULT 0,
    updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ai.credit_packs (
    code        text PRIMARY KEY,
    name        text NOT NULL,
    credits     integer NOT NULL CHECK (credits > 0),
    price_minor bigint NOT NULL CHECK (price_minor > 0),
    currency    char(3) NOT NULL,
    valid_days  integer CHECK (valid_days IS NULL OR valid_days > 0),
    active      boolean NOT NULL DEFAULT true,
    sort_order  integer NOT NULL DEFAULT 0,
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ai.subscriptions (
    id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                  uuid NOT NULL REFERENCES ai.users(id),
    plan_code                text NOT NULL REFERENCES ai.plans(code),
    provider                 text NOT NULL,
    provider_subscription_id text,
    status                   text NOT NULL CHECK (status IN ('created', 'authenticated', 'active', 'pending', 'halted', 'cancelled', 'completed', 'expired')),
    current_period_start     timestamptz,
    current_period_end       timestamptz,
    cancel_at_period_end     boolean NOT NULL DEFAULT false,
    created_at               timestamptz NOT NULL DEFAULT now(),
    updated_at               timestamptz NOT NULL DEFAULT now(),
    UNIQUE (provider, provider_subscription_id)
);
CREATE INDEX subscriptions_user ON ai.subscriptions (user_id, created_at DESC);
-- One live subscription per user. A second checkout must cancel or upgrade the first.
CREATE UNIQUE INDEX subscriptions_one_live ON ai.subscriptions (user_id)
    WHERE status IN ('created', 'authenticated', 'active', 'pending');

CREATE TABLE ai.payments (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             uuid NOT NULL REFERENCES ai.users(id),
    provider            text NOT NULL,
    purpose             text NOT NULL CHECK (purpose IN ('credit_pack', 'subscription')),
    reference           text NOT NULL,
    provider_order_id   text,
    provider_payment_id text,
    amount_minor        bigint NOT NULL CHECK (amount_minor >= 0),
    currency            char(3) NOT NULL,
    status              text NOT NULL CHECK (status IN ('created', 'captured', 'failed', 'refunded', 'partially_refunded')),
    refunded_minor      bigint NOT NULL DEFAULT 0 CHECK (refunded_minor >= 0),
    credits_granted     integer NOT NULL DEFAULT 0,
    failure_reason      text,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    UNIQUE (provider, provider_order_id),
    UNIQUE (provider, provider_payment_id)
);
CREATE INDEX payments_user ON ai.payments (user_id, created_at DESC);
CREATE INDEX payments_status ON ai.payments (status, created_at DESC);

-- Webhook dedup. A provider redelivers; the second delivery must be a no-op.
CREATE TABLE ai.webhook_events (
    provider    text NOT NULL,
    event_id    text NOT NULL,
    event_type  text NOT NULL,
    received_at timestamptz NOT NULL DEFAULT now(),
    processed_at timestamptz,
    error       text,
    PRIMARY KEY (provider, event_id)
);

-- ---------------------------------------------------------------- credits

-- Row-per-user lock target. Every balance change takes FOR UPDATE on this row first, which
-- is what makes concurrent reservations unable to overdraw.
CREATE TABLE ai.wallets (
    user_id    uuid PRIMARY KEY REFERENCES ai.users(id),
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Credits arrive in buckets so each grant keeps its own source and expiry.
CREATE TABLE ai.credit_buckets (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid NOT NULL REFERENCES ai.users(id),
    source     text NOT NULL CHECK (source IN ('subscription', 'purchase', 'promotional', 'refund', 'adjustment')),
    granted    bigint NOT NULL CHECK (granted > 0),
    remaining  bigint NOT NULL CHECK (remaining >= 0),
    expires_at timestamptz,
    origin_ref text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (remaining <= granted),
    -- A payment, coupon or period can fund at most one bucket.
    UNIQUE (user_id, origin_ref)
);
CREATE INDEX credit_buckets_spendable ON ai.credit_buckets (user_id, expires_at NULLS LAST) WHERE remaining > 0;

CREATE TABLE ai.credit_reservations (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         uuid NOT NULL REFERENCES ai.users(id),
    amount          bigint NOT NULL CHECK (amount > 0),
    captured_amount bigint CHECK (captured_amount IS NULL OR captured_amount >= 0),
    status          text NOT NULL CHECK (status IN ('held', 'captured', 'released')),
    created_at      timestamptz NOT NULL DEFAULT now(),
    settled_at      timestamptz,
    CHECK (captured_amount IS NULL OR captured_amount <= amount)
);

CREATE TABLE ai.reservation_allocations (
    reservation_id uuid NOT NULL REFERENCES ai.credit_reservations(id),
    bucket_id      uuid NOT NULL REFERENCES ai.credit_buckets(id),
    amount         bigint NOT NULL CHECK (amount > 0),
    PRIMARY KEY (reservation_id, bucket_id)
);

CREATE TABLE ai.credit_ledger (
    id              bigserial PRIMARY KEY,
    user_id         uuid NOT NULL REFERENCES ai.users(id),
    entry_type      text NOT NULL CHECK (entry_type IN ('grant', 'reserve', 'release', 'expire', 'revoke')),
    amount          bigint NOT NULL CHECK (amount <> 0),
    balance_after   bigint NOT NULL CHECK (balance_after >= 0),
    bucket_id       uuid REFERENCES ai.credit_buckets(id),
    reservation_id  uuid REFERENCES ai.credit_reservations(id),
    source          text,
    reason          text NOT NULL,
    actor_user_id   uuid REFERENCES ai.users(id),
    idempotency_key text UNIQUE,
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX credit_ledger_user ON ai.credit_ledger (user_id, id DESC);

CREATE FUNCTION ai.forbid_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END $$;

CREATE TRIGGER credit_ledger_append_only BEFORE UPDATE OR DELETE ON ai.credit_ledger
    FOR EACH ROW EXECUTE FUNCTION ai.forbid_mutation();

-- ---------------------------------------------------------------- generation

CREATE TABLE ai.projects (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL REFERENCES ai.users(id),
    name        text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
    description text,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    deleted_at  timestamptz
);
CREATE INDEX projects_user ON ai.projects (user_id, updated_at DESC) WHERE deleted_at IS NULL;

CREATE TABLE ai.api_keys (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           uuid NOT NULL REFERENCES ai.users(id),
    name              text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    prefix            text NOT NULL,
    key_hash          text NOT NULL UNIQUE,
    rate_limit_per_min integer NOT NULL DEFAULT 60 CHECK (rate_limit_per_min > 0),
    last_used_at      timestamptz,
    created_at        timestamptz NOT NULL DEFAULT now(),
    revoked_at        timestamptz
);
CREATE INDEX api_keys_user ON ai.api_keys (user_id, created_at DESC);

CREATE TABLE ai.generation_jobs (
    id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                  uuid NOT NULL REFERENCES ai.users(id),
    api_key_id               uuid REFERENCES ai.api_keys(id),
    project_id               uuid REFERENCES ai.projects(id),
    model_id                 text NOT NULL,
    category                 text NOT NULL,
    task                     text NOT NULL,
    status                   text NOT NULL CHECK (status IN ('queued', 'submitted', 'running', 'succeeded', 'failed', 'canceled')),
    input                    jsonb NOT NULL,
    provider                 text NOT NULL,
    provider_model_id        text NOT NULL,
    provider_request_id      text,
    provider_status_url      text,
    provider_response_url    text,
    provider_cancel_url      text,
    reservation_id           uuid REFERENCES ai.credit_reservations(id),
    estimated_credits        integer NOT NULL CHECK (estimated_credits > 0),
    charged_credits          integer,
    estimated_cost_usd_micros bigint,
    actual_cost_usd_micros   bigint,
    attempts                 integer NOT NULL DEFAULT 0,
    next_poll_at             timestamptz NOT NULL DEFAULT now(),
    locked_until             timestamptz,
    error_code               text,
    error_message            text,
    idempotency_key          text,
    created_at               timestamptz NOT NULL DEFAULT now(),
    submitted_at             timestamptz,
    completed_at             timestamptz,
    updated_at               timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX generation_jobs_idem ON ai.generation_jobs (user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE UNIQUE INDEX generation_jobs_provider_req ON ai.generation_jobs (provider, provider_request_id) WHERE provider_request_id IS NOT NULL;
CREATE INDEX generation_jobs_user ON ai.generation_jobs (user_id, created_at DESC);
CREATE INDEX generation_jobs_work ON ai.generation_jobs (next_poll_at) WHERE status IN ('queued', 'submitted', 'running');
CREATE INDEX generation_jobs_status ON ai.generation_jobs (status, created_at DESC);

CREATE TABLE ai.generation_outputs (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id       uuid NOT NULL REFERENCES ai.generation_jobs(id),
    user_id      uuid NOT NULL REFERENCES ai.users(id),
    position     integer NOT NULL DEFAULT 0,
    kind         text NOT NULL CHECK (kind IN ('image', 'video', 'audio', 'model3d', 'text')),
    storage_key  text,
    content_type text,
    bytes        bigint,
    width        integer,
    height       integer,
    text_content text,
    created_at   timestamptz NOT NULL DEFAULT now(),
    deleted_at   timestamptz,
    UNIQUE (job_id, position)
);
CREATE INDEX generation_outputs_user ON ai.generation_outputs (user_id, created_at DESC) WHERE deleted_at IS NULL;

CREATE TABLE ai.project_items (
    project_id uuid NOT NULL REFERENCES ai.projects(id),
    output_id  uuid NOT NULL REFERENCES ai.generation_outputs(id),
    added_at   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (project_id, output_id)
);

CREATE TABLE ai.favorites (
    user_id    uuid NOT NULL REFERENCES ai.users(id),
    output_id  uuid NOT NULL REFERENCES ai.generation_outputs(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, output_id)
);

-- Uploaded source media (image-to-video, image-to-3D, transcription input).
CREATE TABLE ai.uploads (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid NOT NULL REFERENCES ai.users(id),
    storage_key  text NOT NULL,
    content_type text NOT NULL,
    bytes        bigint NOT NULL,
    sha256       text NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX uploads_user ON ai.uploads (user_id, created_at DESC);

-- ---------------------------------------------------------------- developer API

CREATE TABLE ai.api_usage (
    id          bigserial PRIMARY KEY,
    api_key_id  uuid NOT NULL REFERENCES ai.api_keys(id),
    user_id     uuid NOT NULL REFERENCES ai.users(id),
    method      text NOT NULL,
    path        text NOT NULL,
    status      integer NOT NULL,
    job_id      uuid,
    duration_ms integer,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX api_usage_key ON ai.api_usage (api_key_id, created_at DESC);
CREATE INDEX api_usage_user ON ai.api_usage (user_id, created_at DESC);

CREATE TABLE ai.developer_webhooks (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           uuid NOT NULL REFERENCES ai.users(id),
    url               text NOT NULL,
    -- AES-256-GCM under SECRETS_KEY. Kept reversible because we sign outgoing deliveries with it.
    secret_ciphertext text NOT NULL,
    active            boolean NOT NULL DEFAULT true,
    created_at        timestamptz NOT NULL DEFAULT now(),
    disabled_at       timestamptz
);
CREATE INDEX developer_webhooks_user ON ai.developer_webhooks (user_id) WHERE active;

CREATE TABLE ai.webhook_deliveries (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    webhook_id    uuid NOT NULL REFERENCES ai.developer_webhooks(id),
    job_id        uuid NOT NULL REFERENCES ai.generation_jobs(id),
    event         text NOT NULL,
    status        text NOT NULL CHECK (status IN ('pending', 'delivered', 'failed')),
    attempts      integer NOT NULL DEFAULT 0,
    next_attempt_at timestamptz NOT NULL DEFAULT now(),
    last_status   integer,
    last_error    text,
    created_at    timestamptz NOT NULL DEFAULT now(),
    UNIQUE (webhook_id, job_id, event)
);
CREATE INDEX webhook_deliveries_due ON ai.webhook_deliveries (next_attempt_at) WHERE status = 'pending';

-- ---------------------------------------------------------------- engagement & admin

CREATE TABLE ai.notifications (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid NOT NULL REFERENCES ai.users(id),
    kind       text NOT NULL,
    title      text NOT NULL,
    body       text,
    link       text,
    read_at    timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user ON ai.notifications (user_id, created_at DESC);

CREATE TABLE ai.coupons (
    code            text PRIMARY KEY CHECK (code ~ '^[A-Z0-9_-]{3,40}$'),
    credits         integer NOT NULL CHECK (credits > 0),
    valid_days      integer CHECK (valid_days IS NULL OR valid_days > 0),
    max_redemptions integer CHECK (max_redemptions IS NULL OR max_redemptions > 0),
    redeemed_count  integer NOT NULL DEFAULT 0,
    expires_at      timestamptz,
    active          boolean NOT NULL DEFAULT true,
    created_by      uuid REFERENCES ai.users(id),
    created_at      timestamptz NOT NULL DEFAULT now(),
    CHECK (max_redemptions IS NULL OR redeemed_count <= max_redemptions)
);

CREATE TABLE ai.coupon_redemptions (
    coupon_code text NOT NULL REFERENCES ai.coupons(code),
    user_id     uuid NOT NULL REFERENCES ai.users(id),
    redeemed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (coupon_code, user_id)
);

CREATE TABLE ai.referrals (
    referrer_id uuid NOT NULL REFERENCES ai.users(id),
    referred_id uuid NOT NULL UNIQUE REFERENCES ai.users(id),
    created_at  timestamptz NOT NULL DEFAULT now(),
    CHECK (referrer_id <> referred_id)
);

CREATE TABLE ai.audit_logs (
    id            bigserial PRIMARY KEY,
    actor_user_id uuid REFERENCES ai.users(id),
    action        text NOT NULL,
    target_type   text,
    target_id     text,
    details       jsonb NOT NULL DEFAULT '{}',
    created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_created ON ai.audit_logs (created_at DESC);
CREATE INDEX audit_logs_target ON ai.audit_logs (target_type, target_id);

CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON ai.audit_logs
    FOR EACH ROW EXECUTE FUNCTION ai.forbid_mutation();
