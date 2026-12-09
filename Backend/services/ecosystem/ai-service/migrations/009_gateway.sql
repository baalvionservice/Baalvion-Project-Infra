-- Multi-provider gateway. Providers and models become records an admin can edit; the code keeps
-- only the adapters. Tables live in the `ai` schema, so `ai.providers` is the "ai_providers" of
-- the design. Existing rows are carried over, never recreated.

ALTER TABLE ai.provider_settings RENAME TO providers;
ALTER TABLE ai.providers RENAME COLUMN provider TO id;
ALTER TABLE ai.providers
    ADD COLUMN name               text,
    -- Which code adapter speaks to this provider. NULL = recorded, but nothing can call it yet.
    ADD COLUMN adapter            text,
    ADD COLUMN docs_url           text,
    ADD COLUMN pricing_url        text,
    ADD COLUMN terms_url          text,
    ADD COLUMN auth_method        text,
    ADD COLUMN rate_limit_note    text,
    ADD COLUMN terms_summary      text,
    ADD COLUMN timeout_ms         integer NOT NULL DEFAULT 20000 CHECK (timeout_ms BETWEEN 1000 AND 180000),
    ADD COLUMN priority           integer NOT NULL DEFAULT 100,
    -- Contractual permission to serve customers through the web app / the developer API.
    -- Off until someone records the written basis for it.
    ADD COLUMN allow_app          boolean NOT NULL DEFAULT false,
    ADD COLUMN allow_api          boolean NOT NULL DEFAULT false,
    ADD COLUMN permission_note    text,
    ADD COLUMN permission_by      uuid REFERENCES ai.users(id),
    ADD COLUMN permission_at      timestamptz,
    ADD COLUMN last_success_at    timestamptz,
    ADD COLUMN last_failure_at    timestamptz,
    ADD COLUMN last_error         text,
    ADD COLUMN consecutive_failures integer NOT NULL DEFAULT 0,
    ADD COLUMN circuit_open_until timestamptz,
    ADD COLUMN last_checked_at    timestamptz,
    ADD COLUMN last_check_ok      boolean,
    ADD COLUMN last_check_detail  text,
    ADD COLUMN last_synced_at     timestamptz,
    ADD COLUMN created_at         timestamptz NOT NULL DEFAULT now();

CREATE TABLE ai.provider_credentials (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id text NOT NULL REFERENCES ai.providers(id),
    name        text NOT NULL CHECK (name IN ('api_key', 'billing_key', 'webhook_secret')),
    -- AES-256-GCM under SECRETS_KEY. The plain value is never returned by any endpoint.
    ciphertext  text NOT NULL,
    last4       text NOT NULL,
    created_by  uuid REFERENCES ai.users(id),
    created_at  timestamptz NOT NULL DEFAULT now(),
    revoked_at  timestamptz
);
CREATE UNIQUE INDEX provider_credentials_active ON ai.provider_credentials (provider_id, name) WHERE revoked_at IS NULL;

CREATE TABLE ai.provider_checks (
    id          bigserial PRIMARY KEY,
    provider_id text NOT NULL REFERENCES ai.providers(id),
    ok          boolean NOT NULL,
    latency_ms  integer,
    detail      text,
    checked_by  uuid REFERENCES ai.users(id),
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX provider_checks_recent ON ai.provider_checks (provider_id, created_at DESC);

CREATE TABLE ai.model_categories (
    code  text PRIMARY KEY,
    label text NOT NULL,
    media text NOT NULL CHECK (media IN ('image', 'video', 'audio', '3d', 'text')),
    sort  integer NOT NULL
);
INSERT INTO ai.model_categories (code, label, media, sort) VALUES
    ('text_to_image', 'Image generation', 'image', 10),
    ('image_to_image', 'Image editing', 'image', 11),
    ('inpaint', 'Inpainting', 'image', 12),
    ('upscale', 'Image enhancement', 'image', 13),
    ('remove_background', 'Background removal', 'image', 14),
    ('text_to_video', 'Video generation', 'video', 20),
    ('image_to_video', 'Image to video', 'video', 21),
    ('video_edit', 'Video editing', 'video', 22),
    ('text_generation', 'Text generation', 'text', 30),
    ('sound_effect', 'Audio generation', 'audio', 40),
    ('music', 'Music generation', 'audio', 41),
    ('text_to_speech', 'Text to speech', 'audio', 42),
    ('transcribe', 'Speech to text', 'audio', 43),
    ('voice', 'Voice generation', 'audio', 44),
    ('image_to_3d', '3D generation', '3d', 50),
    ('other', 'Other', 'image', 90);

CREATE TABLE ai.models (
    id                text PRIMARY KEY CHECK (id ~ '^[a-z0-9][a-z0-9.-]{1,79}$'),
    -- Same logical model across providers; routing chooses among the members.
    family            text NOT NULL,
    provider_id       text NOT NULL REFERENCES ai.providers(id),
    provider_model_id text NOT NULL,
    name              text NOT NULL,
    description       text NOT NULL DEFAULT '',
    media             text NOT NULL CHECK (media IN ('image', 'video', 'audio', '3d', 'text')),
    task              text NOT NULL REFERENCES ai.model_categories(code),
    tier              text NOT NULL DEFAULT 'quality' CHECK (tier IN ('fast', 'quality', 'premium', 'tool')),
    params            jsonb NOT NULL,
    input_map         jsonb NOT NULL,
    output_map        jsonb NOT NULL,
    constraints       jsonb NOT NULL DEFAULT '{}',
    pricing           jsonb,
    price_basis       text NOT NULL DEFAULT 'none' CHECK (price_basis IN ('listed', 'published_example', 'live_api', 'none')),
    price_checked_at  timestamptz,
    credits_override  integer CHECK (credits_override IS NULL OR credits_override > 0),
    commercial_use    text NOT NULL DEFAULT 'unverified' CHECK (commercial_use IN ('permitted', 'restricted', 'unverified')),
    licence_note      text,
    doc_url           text,
    typical_seconds   integer,
    enabled           boolean NOT NULL DEFAULT true,
    -- Set by the first successful real generation. Customers cannot use an unverified model.
    verified_at       timestamptz,
    verified_job_id   uuid,
    version           integer NOT NULL DEFAULT 1,
    sort              integer NOT NULL DEFAULT 100,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    updated_by        uuid REFERENCES ai.users(id)
);
CREATE INDEX models_family ON ai.models (family);
CREATE INDEX models_provider ON ai.models (provider_id);

CREATE TABLE ai.model_price_history (
    id         bigserial PRIMARY KEY,
    model_id   text NOT NULL REFERENCES ai.models(id),
    pricing    jsonb,
    basis      text NOT NULL,
    source     text NOT NULL,
    changed_by uuid REFERENCES ai.users(id),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX model_price_history_model ON ai.model_price_history (model_id, id DESC);

CREATE TABLE ai.routing_rules (
    family     text PRIMARY KEY,
    strategy   text NOT NULL DEFAULT 'priority' CHECK (strategy IN ('priority', 'lowest_cost', 'fastest', 'balanced')),
    failover   boolean NOT NULL DEFAULT true,
    updated_by uuid REFERENCES ai.users(id),
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE ai.generation_jobs
    ADD COLUMN channel         text NOT NULL DEFAULT 'app' CHECK (channel IN ('app', 'api', 'staff_test')),
    ADD COLUMN requested_model text,
    ADD COLUMN routing         jsonb NOT NULL DEFAULT '{}',
    ADD COLUMN provider_error  boolean NOT NULL DEFAULT false;
CREATE INDEX generation_jobs_model_recent ON ai.generation_jobs (model_id, completed_at DESC);

COMMENT ON TABLE ai.model_settings IS 'Superseded by ai.models (2026-11-29). Historical; its values were copied across when the registry was seeded.';

UPDATE ai.providers SET
    name = 'fal.ai', adapter = 'fal', priority = 10,
    docs_url = 'https://fal.ai/docs', pricing_url = 'https://fal.ai/pricing', terms_url = 'https://fal.ai/terms',
    auth_method = 'API key (Authorization: Key)',
    rate_limit_note = 'New accounts run 2 requests at once; rises with spend, self-serve maximum 40. Extra requests queue.',
    terms_summary = 'Terms (8 Sep 2026): 4(b) allows end users through your own solution; also bars exposing fal APIs directly to end users, reselling, and competing products. End users must be 18+ and bound by equivalent terms. Get written confirmation, especially for a developer API.'
WHERE id = 'fal';

INSERT INTO ai.providers (id, name, adapter, priority, enabled, max_inflight, docs_url, pricing_url, terms_url, auth_method, rate_limit_note, terms_summary) VALUES
    ('replicate', 'Replicate', 'replicate', 20, true, 20,
     'https://replicate.com/docs/reference/http', 'https://replicate.com/pricing', 'https://replicate.com/terms',
     'API token (Authorization: Bearer)', '600 prediction creations a minute; lower when credit is near zero.',
     'Terms (1 Apr 2026): 2.7(c)(iii) bars making the service available to any person, including as SaaS. No clause permits serving your own customers. Written permission needed.'),
    ('runware', 'Runware', 'runware', 30, true, 10,
     'https://runware.ai/docs', 'https://runware.ai/docs/models-api/pricing.md', 'https://runware.ai/terms',
     'API key (Authorization: Bearer)', 'No published numeric limit; 2-4 concurrent requests recommended.',
     'Terms (29 Sep 2026): reselling or providing the services as a competing API/service is prohibited without written permission.');
