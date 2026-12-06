-- A record of each email sent to a buyer, so that nobody is mailed the same thing twice in a day
-- and the team can see what a buyer was sent.
CREATE TABLE buyer_emails (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  UUID NOT NULL,
  lead_id    UUID NOT NULL,
  kind       TEXT NOT NULL CHECK (kind IN ('homes')),
  unit_ids   UUID[] NOT NULL DEFAULT '{}',
  status     TEXT NOT NULL CHECK (status IN ('sent','queued','failed')),
  sent_by    TEXT NOT NULL,
  sent_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, lead_id) REFERENCES leads(tenant_id, id)
);
CREATE INDEX idx_buyer_emails_lead ON buyer_emails(tenant_id, lead_id, sent_at DESC);

ALTER TABLE buyer_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE buyer_emails FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON buyer_emails
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
