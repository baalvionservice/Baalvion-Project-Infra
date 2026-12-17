-- 093 — A request for a truck or a container, sent to a transport partner, and the partners' quotes.
--
-- A party to an order asks for transport (a truck to collect the goods, a container, or both). The
-- request goes to one chosen partner, or to every active logistics company ("open"), who answer with a
-- price. The requester accepts one quote; that partner is then added to the order as its freight
-- forwarder and sees the full pickup address.
--
-- WHO SEES WHAT (enforced here as well as in the application):
--   a request: the organisation that made it, a partner it was sent to, and any partner that has quoted.
--   a quote:   the partner that made it, and the organisation whose request it answers.
--   an open request, before any partner has quoted: only the summary returned by
--   tradeops.transport_open_requests() — city and country, goods, weight, dates. The street address and
--   the requester's identity are not in it.
-- Prices here are the partner's own price for the transport. They are not the order's commercial terms.
--
-- Column names avoid a bare org_id on purpose (these are two-party records, not single-tenant rows).
-- migrate.js splits statements on ";" at end of line, so every function body below is on one line.

CREATE TABLE IF NOT EXISTS tradeops.transport_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    journey_id uuid NOT NULL REFERENCES tradeops.order_journeys(id),
    requester_org_id text NOT NULL,
    requester_user_id text,
    service text NOT NULL CHECK (service IN ('truck_pickup','container_booking','truck_and_container')),
    target_org_id text,
    pickup_address text NOT NULL CHECK (length(btrim(pickup_address)) BETWEEN 5 AND 500),
    pickup_city text NOT NULL CHECK (length(btrim(pickup_city)) BETWEEN 1 AND 120),
    pickup_country char(2) NOT NULL,
    deliver_to text,
    cargo_description text NOT NULL CHECK (length(btrim(cargo_description)) BETWEEN 2 AND 300),
    weight_kg numeric(12,2) NOT NULL CHECK (weight_kg > 0 AND weight_kg <= 1000000),
    container_type text CHECK (container_type IN ('20GP','40GP','40HC','20RF','40RF')),
    container_count integer CHECK (container_count BETWEEN 1 AND 100),
    truck_type text CHECK (truck_type IN ('open_body','closed_body','flatbed','refrigerated','tipper','trailer')),
    ready_date date NOT NULL,
    notes text CHECK (length(notes) <= 1000),
    status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','awarded','cancelled')),
    awarded_quote_id uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chk_transport_container CHECK (service = 'truck_pickup' OR (container_type IS NOT NULL AND container_count IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_transport_requests_journey ON tradeops.transport_requests (journey_id, created_at);
CREATE INDEX IF NOT EXISTS idx_transport_requests_open ON tradeops.transport_requests (status, created_at) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS idx_transport_requests_target ON tradeops.transport_requests (target_org_id) WHERE target_org_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS tradeops.transport_quotes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id uuid NOT NULL REFERENCES tradeops.transport_requests(id),
    partner_org_id text NOT NULL,
    partner_user_id text,
    status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','accepted','declined','withdrawn')),
    price numeric(14,2) CHECK (price > 0),
    currency char(3),
    valid_until date,
    note text CHECK (length(note) <= 1000),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_transport_quote_partner UNIQUE (request_id, partner_org_id),
    CONSTRAINT chk_transport_quote_price CHECK (status IN ('declined','withdrawn') OR (price IS NOT NULL AND currency IS NOT NULL))
);

CREATE OR REPLACE FUNCTION tradeops.transport_request_owner(p_request uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = tradeops, pg_temp AS $$ SELECT requester_org_id FROM tradeops.transport_requests WHERE id = p_request $$;

CREATE OR REPLACE FUNCTION tradeops.transport_partner_involved(p_request uuid, p_org text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = tradeops, pg_temp AS $$ SELECT p_org IS NOT NULL AND (EXISTS (SELECT 1 FROM tradeops.transport_requests r WHERE r.id = p_request AND r.target_org_id = p_org) OR EXISTS (SELECT 1 FROM tradeops.transport_quotes q WHERE q.request_id = p_request AND q.partner_org_id = p_org)) $$;

CREATE OR REPLACE FUNCTION tradeops.transport_open_requests() RETURNS TABLE (id uuid, service text, pickup_city text, pickup_country char, deliver_to text, cargo_description text, weight_kg numeric, container_type text, container_count integer, truck_type text, ready_date date, created_at timestamptz) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = tradeops, pg_temp AS $$ SELECT r.id, r.service, r.pickup_city, r.pickup_country, r.deliver_to, r.cargo_description, r.weight_kg, r.container_type, r.container_count, r.truck_type, r.ready_date, r.created_at FROM tradeops.transport_requests r WHERE r.status = 'open' AND r.target_org_id IS NULL AND r.ready_date >= current_date ORDER BY r.created_at DESC LIMIT 200 $$;

REVOKE ALL ON FUNCTION tradeops.transport_open_requests() FROM PUBLIC;

ALTER TABLE tradeops.transport_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE tradeops.transport_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE tradeops.transport_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE tradeops.transport_quotes FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS transport_requests_read ON tradeops.transport_requests;
CREATE POLICY transport_requests_read ON tradeops.transport_requests FOR SELECT USING (requester_org_id = tradeops.current_party_org() OR tradeops.transport_partner_involved(id, tradeops.current_party_org()));

DROP POLICY IF EXISTS transport_requests_insert ON tradeops.transport_requests;
CREATE POLICY transport_requests_insert ON tradeops.transport_requests FOR INSERT WITH CHECK (requester_org_id = tradeops.current_party_org() AND tradeops.party_can(journey_id, tradeops.current_party_org(), 'journey.view'));

DROP POLICY IF EXISTS transport_requests_update ON tradeops.transport_requests;
CREATE POLICY transport_requests_update ON tradeops.transport_requests FOR UPDATE USING (requester_org_id = tradeops.current_party_org()) WITH CHECK (requester_org_id = tradeops.current_party_org());

DROP POLICY IF EXISTS transport_quotes_read ON tradeops.transport_quotes;
CREATE POLICY transport_quotes_read ON tradeops.transport_quotes FOR SELECT USING (partner_org_id = tradeops.current_party_org() OR tradeops.transport_request_owner(request_id) = tradeops.current_party_org());

DROP POLICY IF EXISTS transport_quotes_insert ON tradeops.transport_quotes;
CREATE POLICY transport_quotes_insert ON tradeops.transport_quotes FOR INSERT WITH CHECK (partner_org_id = tradeops.current_party_org());

DROP POLICY IF EXISTS transport_quotes_update ON tradeops.transport_quotes;
CREATE POLICY transport_quotes_update ON tradeops.transport_quotes FOR UPDATE USING (partner_org_id = tradeops.current_party_org() OR tradeops.transport_request_owner(request_id) = tradeops.current_party_org()) WITH CHECK (partner_org_id = tradeops.current_party_org() OR tradeops.transport_request_owner(request_id) = tradeops.current_party_org());
