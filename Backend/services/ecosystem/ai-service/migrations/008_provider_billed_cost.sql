-- What fal actually charged for each request (its billing-events API), next to our estimate, so
-- margins are measured rather than assumed. Filled by the worker some minutes after completion.
ALTER TABLE ai.generation_jobs ADD COLUMN provider_billed_usd_micros bigint;
ALTER TABLE ai.generation_jobs ADD COLUMN provider_billed_at timestamptz;
CREATE INDEX generation_jobs_unbilled ON ai.generation_jobs (completed_at)
    WHERE provider_billed_at IS NULL AND provider_request_id IS NOT NULL;
