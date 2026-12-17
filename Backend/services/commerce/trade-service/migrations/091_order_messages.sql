-- 091 — Messages between the organisations on an order journey.
--
-- Two channels per order:
--   'private' — buyer and seller only (needs commercial.view). Price and payment talk lives here, so a
--               freight forwarder or customs broker can never read it.
--   'shared'  — every active party to the order (anyone with journey.view).
--
-- A message cannot be edited or deleted: the history is the record of what each side was told.
-- Reading and writing follow the same party_can() rule as the rest of the journey. A separate small
-- table remembers how far each organisation has read, so the screen can show what is new.
--
-- migrate.js splits statements on ";" at end of line, so every function body below is on one line.

CREATE TABLE IF NOT EXISTS tradeops.order_messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    journey_id uuid NOT NULL REFERENCES tradeops.order_journeys(id),
    channel text NOT NULL CHECK (channel IN ('private','shared')),
    sender_org_id text NOT NULL,
    sender_user_id text,
    sender_role text NOT NULL,
    body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 4000),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_messages_journey ON tradeops.order_messages (journey_id, channel, created_at);

CREATE TABLE IF NOT EXISTS tradeops.order_message_reads (
    journey_id uuid NOT NULL REFERENCES tradeops.order_journeys(id),
    org_id text NOT NULL,
    channel text NOT NULL CHECK (channel IN ('private','shared')),
    last_read_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (journey_id, org_id, channel)
);

CREATE OR REPLACE FUNCTION tradeops.can_use_channel(p_journey uuid, p_org text, p_channel text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = tradeops, pg_temp AS $$ SELECT CASE WHEN p_channel = 'private' THEN tradeops.party_can(p_journey, p_org, 'commercial.view') WHEN p_channel = 'shared' THEN tradeops.party_can(p_journey, p_org, 'journey.view') ELSE false END $$;

CREATE OR REPLACE FUNCTION tradeops.forbid_message_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'order_messages cannot be edited or deleted'; END $$;

DROP TRIGGER IF EXISTS trg_order_messages_immutable ON tradeops.order_messages;

CREATE TRIGGER trg_order_messages_immutable BEFORE UPDATE OR DELETE ON tradeops.order_messages FOR EACH ROW EXECUTE FUNCTION tradeops.forbid_message_change();

ALTER TABLE tradeops.order_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE tradeops.order_messages FORCE ROW LEVEL SECURITY;
ALTER TABLE tradeops.order_message_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE tradeops.order_message_reads FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS messages_read ON tradeops.order_messages;
CREATE POLICY messages_read ON tradeops.order_messages FOR SELECT USING (tradeops.can_use_channel(journey_id, tradeops.current_party_org(), channel));

DROP POLICY IF EXISTS messages_insert ON tradeops.order_messages;
CREATE POLICY messages_insert ON tradeops.order_messages FOR INSERT WITH CHECK (sender_org_id = tradeops.current_party_org() AND tradeops.can_use_channel(journey_id, tradeops.current_party_org(), channel));

DROP POLICY IF EXISTS order_message_reads_tenant_isolation ON tradeops.order_message_reads;
CREATE POLICY order_message_reads_tenant_isolation ON tradeops.order_message_reads FOR ALL USING (org_id = tradeops.current_party_org() AND tradeops.can_use_channel(journey_id, org_id, channel)) WITH CHECK (org_id = tradeops.current_party_org() AND tradeops.can_use_channel(journey_id, org_id, channel));
