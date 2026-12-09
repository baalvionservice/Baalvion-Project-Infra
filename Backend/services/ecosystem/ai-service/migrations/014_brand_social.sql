CREATE TABLE ai.content_folders (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid NOT NULL REFERENCES ai.organizations(id),
    name            text NOT NULL,
    created_by      uuid NOT NULL REFERENCES ai.users(id),
    created_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (organization_id, name)
);

CREATE TABLE ai.brands (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id  uuid NOT NULL REFERENCES ai.organizations(id),
    name             text NOT NULL,
    tagline          text,
    description      text,
    voice            text,
    visual_style     text,
    language         text NOT NULL DEFAULT 'en',
    colors           jsonb NOT NULL DEFAULT '[]',
    default_hashtags text[] NOT NULL DEFAULT '{}',
    descriptions     jsonb NOT NULL DEFAULT '[]',
    preferences      jsonb NOT NULL DEFAULT '{}',
    logo_upload_id   uuid REFERENCES ai.uploads(id) ON DELETE SET NULL,
    created_by       uuid NOT NULL REFERENCES ai.users(id),
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    deleted_at       timestamptz
);
CREATE INDEX brands_org ON ai.brands (organization_id) WHERE deleted_at IS NULL;

-- Reusable generation prompts and caption templates.
CREATE TABLE ai.brand_snippets (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid NOT NULL REFERENCES ai.organizations(id),
    brand_id        uuid REFERENCES ai.brands(id),
    kind            text NOT NULL CHECK (kind IN ('prompt', 'caption')),
    name            text NOT NULL,
    body            text NOT NULL,
    created_by      uuid NOT NULL REFERENCES ai.users(id),
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX brand_snippets_org ON ai.brand_snippets (organization_id, kind);

ALTER TABLE ai.uploads
    ADD COLUMN folder_id uuid REFERENCES ai.content_folders(id) ON DELETE SET NULL,
    ADD COLUMN brand_id  uuid REFERENCES ai.brands(id) ON DELETE SET NULL;

-- Accounts the customer wants to plan for. Nothing here is connected to any platform.
CREATE TABLE ai.social_profiles (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid NOT NULL REFERENCES ai.organizations(id),
    platform        text NOT NULL,
    handle          text NOT NULL,
    created_by      uuid NOT NULL REFERENCES ai.users(id),
    created_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (organization_id, platform, handle)
);

CREATE TABLE ai.hashtag_sets (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid NOT NULL REFERENCES ai.organizations(id),
    name            text NOT NULL,
    tags            text[] NOT NULL,
    created_by      uuid NOT NULL REFERENCES ai.users(id),
    created_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (organization_id, name)
);

CREATE TABLE ai.publishing_queues (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid NOT NULL REFERENCES ai.organizations(id),
    name            text NOT NULL,
    -- [{ "day": 1, "time": "09:00" }], day 0 = Sunday, in the workspace time zone.
    slots           jsonb NOT NULL,
    created_by      uuid NOT NULL REFERENCES ai.users(id),
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ai.posts (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid NOT NULL REFERENCES ai.organizations(id),
    brand_id        uuid REFERENCES ai.brands(id) ON DELETE SET NULL,
    title           text NOT NULL,
    body            text NOT NULL DEFAULT '',
    hashtags        text[] NOT NULL DEFAULT '{}',
    status          text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'due', 'published', 'failed', 'canceled')),
    scheduled_at    timestamptz,
    queue_id        uuid REFERENCES ai.publishing_queues(id) ON DELETE SET NULL,
    -- Raised on every edit, so one person cannot silently overwrite another.
    revision        integer NOT NULL DEFAULT 1,
    created_by      uuid NOT NULL REFERENCES ai.users(id),
    updated_by      uuid REFERENCES ai.users(id),
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    deleted_at      timestamptz
);
CREATE INDEX posts_org ON ai.posts (organization_id, status) WHERE deleted_at IS NULL;
CREATE INDEX posts_calendar ON ai.posts (organization_id, scheduled_at) WHERE deleted_at IS NULL;
CREATE INDEX posts_due ON ai.posts (scheduled_at) WHERE status = 'scheduled' AND deleted_at IS NULL;

CREATE TABLE ai.post_media (
    post_id   uuid NOT NULL REFERENCES ai.posts(id) ON DELETE CASCADE,
    upload_id uuid NOT NULL REFERENCES ai.uploads(id) ON DELETE CASCADE,
    position  integer NOT NULL,
    PRIMARY KEY (post_id, upload_id)
);

-- One per platform a post is meant for. NULL title/body/hashtags inherit from the post.
CREATE TABLE ai.post_targets (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id       uuid NOT NULL REFERENCES ai.posts(id) ON DELETE CASCADE,
    platform      text NOT NULL,
    profile_id    uuid REFERENCES ai.social_profiles(id) ON DELETE SET NULL,
    title         text,
    body          text,
    hashtags      text[],
    status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'due', 'published', 'failed')),
    published_url text,
    published_at  timestamptz,
    error         text,
    UNIQUE (post_id, platform)
);
