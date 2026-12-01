-- Remember what was offered at checkout, so editing a pack cannot change what a payment buys.
ALTER TABLE ai.payments
    ADD COLUMN quoted_credits    integer,
    ADD COLUMN quoted_valid_days integer;

-- Razorpay does not promise delivery order; an older event must not overwrite a newer state.
ALTER TABLE ai.subscriptions ADD COLUMN last_event_at timestamptz;

-- A run's spend was found by pattern-matching idempotency keys, which reads every job.
ALTER TABLE ai.generation_jobs ADD COLUMN workflow_run_id uuid;
UPDATE ai.generation_jobs SET workflow_run_id = split_part(idempotency_key, ':', 2)::uuid
    WHERE idempotency_key ~ '^wf:[0-9a-f-]{36}:';
CREATE INDEX generation_jobs_run ON ai.generation_jobs (workflow_run_id) WHERE workflow_run_id IS NOT NULL;

CREATE INDEX api_usage_age ON ai.api_usage (created_at);
CREATE INDEX notifications_age ON ai.notifications (created_at);
