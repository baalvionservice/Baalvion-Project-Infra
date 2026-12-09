CREATE TABLE ai.workflows (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid NOT NULL REFERENCES ai.organizations(id),
    name            text NOT NULL,
    description     text,
    definition      jsonb NOT NULL,
    revision        integer NOT NULL DEFAULT 1,
    created_by      uuid NOT NULL REFERENCES ai.users(id),
    updated_by      uuid REFERENCES ai.users(id),
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    deleted_at      timestamptz
);
CREATE INDEX workflows_org ON ai.workflows (organization_id) WHERE deleted_at IS NULL;

CREATE TABLE ai.workflow_runs (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_id     uuid REFERENCES ai.workflows(id) ON DELETE SET NULL,
    organization_id uuid NOT NULL REFERENCES ai.organizations(id),
    name            text NOT NULL,
    -- A copy, so editing the workflow never changes a run in progress.
    definition      jsonb NOT NULL,
    inputs          jsonb NOT NULL DEFAULT '{}',
    status          text NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'waiting_approval', 'succeeded', 'failed', 'canceled')),
    current_step    integer NOT NULL DEFAULT 0,
    max_credits     integer CHECK (max_credits >= 0),
    started_by      uuid NOT NULL REFERENCES ai.users(id),
    next_check_at   timestamptz NOT NULL DEFAULT now(),
    locked_until    timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    finished_at     timestamptz
);
CREATE INDEX workflow_runs_org ON ai.workflow_runs (organization_id, created_at DESC);
CREATE INDEX workflow_runs_work ON ai.workflow_runs (next_check_at) WHERE status = 'running';

CREATE TABLE ai.workflow_run_steps (
    run_id      uuid NOT NULL REFERENCES ai.workflow_runs(id) ON DELETE CASCADE,
    position    integer NOT NULL,
    step_key    text NOT NULL,
    type        text NOT NULL,
    name        text NOT NULL,
    status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'waiting', 'succeeded', 'failed')),
    attempt     integer NOT NULL DEFAULT 1,
    job_id      uuid REFERENCES ai.generation_jobs(id),
    output      jsonb,
    error_code  text,
    error       text,
    started_at  timestamptz,
    finished_at timestamptz,
    PRIMARY KEY (run_id, position)
);
