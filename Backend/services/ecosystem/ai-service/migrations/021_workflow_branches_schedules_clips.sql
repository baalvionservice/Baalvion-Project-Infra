-- Conditional steps, scheduled runs and cutting clips from videos.
ALTER TABLE ai.workflow_run_steps DROP CONSTRAINT workflow_run_steps_status_check;
ALTER TABLE ai.workflow_run_steps
    ADD CONSTRAINT workflow_run_steps_status_check CHECK (status IN ('pending', 'running', 'waiting', 'succeeded', 'failed', 'skipped')),
    ADD COLUMN task_id uuid;

CREATE TABLE ai.workflow_schedules (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_id     uuid NOT NULL REFERENCES ai.workflows(id) ON DELETE CASCADE,
    organization_id uuid NOT NULL REFERENCES ai.organizations(id),
    created_by      uuid NOT NULL REFERENCES ai.users(id),
    frequency       text NOT NULL CHECK (frequency IN ('daily', 'weekly')),
    day             integer CHECK (day BETWEEN 0 AND 6),
    time            text NOT NULL CHECK (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    inputs          jsonb NOT NULL DEFAULT '{}',
    -- A run nobody is watching must have a spending limit.
    max_credits     integer NOT NULL CHECK (max_credits >= 0),
    active          boolean NOT NULL DEFAULT true,
    next_run_at     timestamptz NOT NULL,
    last_run_at     timestamptz,
    last_run_id     uuid REFERENCES ai.workflow_runs(id) ON DELETE SET NULL,
    last_error      text,
    failures        integer NOT NULL DEFAULT 0,
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX workflow_schedules_due ON ai.workflow_schedules (next_run_at) WHERE active;

-- Work done by our own ffmpeg: cutting clips and taking the sound out of a video.
CREATE TABLE ai.media_tasks (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid NOT NULL REFERENCES ai.organizations(id),
    user_id         uuid NOT NULL REFERENCES ai.users(id),
    source_id       uuid NOT NULL REFERENCES ai.uploads(id) ON DELETE CASCADE,
    kind            text NOT NULL CHECK (kind IN ('clips', 'audio')),
    spec            jsonb NOT NULL DEFAULT '{}',
    status          text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'succeeded', 'failed')),
    result          jsonb NOT NULL DEFAULT '[]',
    error           text,
    attempts        integer NOT NULL DEFAULT 0,
    locked_until    timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    finished_at     timestamptz
);
CREATE INDEX media_tasks_work ON ai.media_tasks (created_at) WHERE status IN ('queued', 'running');
CREATE INDEX media_tasks_user ON ai.media_tasks (user_id, created_at DESC);
