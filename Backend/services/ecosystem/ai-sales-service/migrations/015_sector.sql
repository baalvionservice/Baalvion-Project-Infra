-- What kind of business each account is, so that the sectors can be looked at separately.

ALTER TABLE workspaces ADD COLUMN industry TEXT;

UPDATE workspaces w SET industry = c.industry FROM customers c WHERE c.workspace_id = w.id;
UPDATE workspaces w SET industry = d.industry FROM demo_accounts d WHERE d.workspace_id = w.id;
