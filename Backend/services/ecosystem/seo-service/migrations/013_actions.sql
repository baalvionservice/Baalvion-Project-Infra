-- The action plan: a fix the team approved, followed until an audit confirms it, and what changed after.
CREATE TABLE actions (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    site_id        uuid NOT NULL REFERENCES sites (id) ON DELETE CASCADE,
    check_id       text NOT NULL,
    status         text NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'done', 'verified', 'dismissed')),
    approved_by    text NOT NULL,
    approved_at    timestamptz NOT NULL DEFAULT now(),
    done_at        timestamptz,
    verified_at    timestamptz,
    verified_audit uuid REFERENCES audits (id) ON DELETE SET NULL,
    -- Pages named when it was approved, to look for again (link ideas) and what things looked like then.
    targets        jsonb NOT NULL DEFAULT '[]',
    baseline       jsonb NOT NULL,
    result         jsonb
);
-- One live action for a fix at a time. A finished or dismissed one can be proposed again.
CREATE UNIQUE INDEX actions_one_live ON actions (site_id, check_id) WHERE status IN ('approved', 'done');
CREATE INDEX actions_site ON actions (site_id, approved_at DESC);

DO $$
DECLARE
    tenant text := current_schema() || '_tenant';
BEGIN
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON actions TO %I', tenant);
    ALTER TABLE actions ENABLE ROW LEVEL SECURITY;
    EXECUTE format('CREATE POLICY own ON actions TO %I USING (EXISTS (SELECT 1 FROM sites s WHERE s.id = actions.site_id))
        WITH CHECK (EXISTS (SELECT 1 FROM sites s WHERE s.id = actions.site_id))', tenant);
END $$;
