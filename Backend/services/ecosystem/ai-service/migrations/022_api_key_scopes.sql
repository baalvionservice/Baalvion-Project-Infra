-- What a key may do, and how much it may spend in a month. Keys made before this keep exactly
-- what they could do then: generating.
ALTER TABLE ai.api_keys
    ADD COLUMN scopes text[] NOT NULL DEFAULT '{generate}',
    ADD COLUMN monthly_credit_limit integer CHECK (monthly_credit_limit IS NULL OR monthly_credit_limit >= 0);
ALTER TABLE ai.workflow_runs ADD COLUMN api_key_id uuid REFERENCES ai.api_keys(id);
CREATE INDEX generation_jobs_api_key ON ai.generation_jobs (api_key_id, created_at) WHERE api_key_id IS NOT NULL;
