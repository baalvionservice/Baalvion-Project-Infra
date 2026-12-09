ALTER TABLE audits ADD COLUMN score integer CHECK (score BETWEEN 0 AND 100);
ALTER TABLE audits ADD COLUMN counts jsonb;
