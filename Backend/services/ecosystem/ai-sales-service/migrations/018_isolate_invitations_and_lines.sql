-- The last two tables that name a business get the same row-level lock as the rest, with
-- narrow openings for the questions that are asked before any business is chosen.

ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON invitations
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
-- Invitations to join Baalvion or its sales team belong to no business.
CREATE POLICY platform_invitations ON invitations
  USING (tenant_id IS NULL) WITH CHECK (tenant_id IS NULL);
-- Whoever holds a link may read and use that one invitation.
CREATE POLICY link_holder ON invitations
  USING (token_hash = current_setting('app.invite_token', true))
  WITH CHECK (token_hash = current_setting('app.invite_token', true));

ALTER TABLE inbound_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE inbound_lines FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON inbound_lines
  USING (tenant_id::text = current_setting('app.current_tenant', true))
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', true));
-- A ringing phone is known only by the number that was dialled.
CREATE POLICY dialled_number ON inbound_lines FOR SELECT
  USING (removed_at IS NULL AND phone_e164 = current_setting('app.dialled_number', true));
-- Baalvion staff rent the numbers and manage them across businesses.
CREATE POLICY number_office ON inbound_lines
  USING (current_setting('app.number_office', true) = 'on')
  WITH CHECK (current_setting('app.number_office', true) = 'on');
