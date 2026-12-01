-- Captured payments are reported to the group payment spine (admin.baalvion.com "All
-- properties") by the worker, retried until it succeeds. A row with spine_reported_at NULL is
-- money this property took that the group panel does not know about yet.
ALTER TABLE ai.payments ADD COLUMN spine_reported_at timestamptz;
ALTER TABLE ai.payments ADD COLUMN spine_attempts integer NOT NULL DEFAULT 0;
ALTER TABLE ai.payments ADD COLUMN spine_last_error text;
CREATE INDEX payments_spine_pending ON ai.payments (created_at)
    WHERE spine_reported_at IS NULL AND status IN ('captured', 'partially_refunded', 'refunded');
