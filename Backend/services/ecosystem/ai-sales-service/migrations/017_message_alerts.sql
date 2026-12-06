-- Emailing a business when its assistant takes an urgent message.

ALTER TABLE workspaces ADD COLUMN alert_emails TEXT[] NOT NULL DEFAULT '{}'
  CHECK (cardinality(alert_emails) <= 3);

CREATE TABLE message_alerts (
  tenant_id  UUID NOT NULL,
  message_id UUID NOT NULL,
  kind       TEXT NOT NULL CHECK (kind IN ('first','reminder')),
  -- While sending, the time after which another round may take the alert over.
  due_at     TIMESTAMPTZ NOT NULL,
  status     TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','sending','sent','failed','not_needed')),
  attempts   INTEGER NOT NULL DEFAULT 0,
  sent_at    TIMESTAMPTZ,
  note       TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, message_id, kind),
  FOREIGN KEY (tenant_id, message_id) REFERENCES call_messages(tenant_id, id)
);
CREATE INDEX idx_message_alerts_due ON message_alerts(due_at) WHERE status IN ('waiting','sending');
CREATE INDEX idx_message_alerts_sent ON message_alerts(tenant_id, sent_at) WHERE sent_at IS NOT NULL;

ALTER TABLE message_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_alerts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON message_alerts
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
-- The sender has to learn which businesses have an alert due. It may only read that.
CREATE POLICY alerter_reads ON message_alerts FOR SELECT
  USING (current_setting('app.alerter', true) = 'on');
