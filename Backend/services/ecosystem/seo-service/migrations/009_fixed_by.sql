-- Which audit confirmed an issue as fixed, so a report can say what changed since the one before.
ALTER TABLE issues ADD COLUMN fixed_audit_id uuid REFERENCES audits (id) ON DELETE SET NULL;
