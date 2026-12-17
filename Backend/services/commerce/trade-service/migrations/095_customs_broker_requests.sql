-- 095 — A request for a customs broker, handled like a transport request.
--
-- A party to an order asks for help clearing the goods through customs in one country (export, import or
-- both sides of it). It goes to every organisation that may act as a customs broker, or to one chosen
-- organisation; they answer with a price, and the requester picks one. That organisation is then added
-- to the order as its customs broker. The request and quote tables, the row-level rules and the
-- "who sees what" rules from migration 093 are reused as they are: a broker that has not won sees only
-- the summary (side, country, goods, HS code), never who is asking.
--
-- migrate.js splits statements on ";" at end of line, so every function body below is on one line.

ALTER TABLE tradeops.transport_requests ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'transport';
ALTER TABLE tradeops.transport_requests ADD COLUMN IF NOT EXISTS customs_side text;
ALTER TABLE tradeops.transport_requests ADD COLUMN IF NOT EXISTS customs_country char(2);
ALTER TABLE tradeops.transport_requests ADD COLUMN IF NOT EXISTS hs_code text;

ALTER TABLE tradeops.transport_requests ALTER COLUMN pickup_address DROP NOT NULL;
ALTER TABLE tradeops.transport_requests ALTER COLUMN pickup_city DROP NOT NULL;
ALTER TABLE tradeops.transport_requests ALTER COLUMN pickup_country DROP NOT NULL;
ALTER TABLE tradeops.transport_requests ALTER COLUMN weight_kg DROP NOT NULL;
ALTER TABLE tradeops.transport_requests ALTER COLUMN ready_date DROP NOT NULL;

ALTER TABLE tradeops.transport_requests DROP CONSTRAINT IF EXISTS transport_requests_service_check;
ALTER TABLE tradeops.transport_requests ADD CONSTRAINT transport_requests_service_check CHECK (service IN ('truck_pickup','container_booking','truck_and_container','customs_clearance'));

ALTER TABLE tradeops.transport_requests DROP CONSTRAINT IF EXISTS chk_transport_container;
ALTER TABLE tradeops.transport_requests ADD CONSTRAINT chk_transport_container CHECK (service IN ('truck_pickup','customs_clearance') OR (container_type IS NOT NULL AND container_count IS NOT NULL));

ALTER TABLE tradeops.transport_requests DROP CONSTRAINT IF EXISTS chk_request_kind;
ALTER TABLE tradeops.transport_requests ADD CONSTRAINT chk_request_kind CHECK (
    (kind = 'transport' AND service <> 'customs_clearance' AND pickup_address IS NOT NULL AND pickup_city IS NOT NULL AND pickup_country IS NOT NULL AND weight_kg IS NOT NULL AND ready_date IS NOT NULL)
    OR (kind = 'customs' AND service = 'customs_clearance' AND customs_side IN ('export','import','both') AND customs_country IS NOT NULL)
);

ALTER TABLE tradeops.transport_requests DROP CONSTRAINT IF EXISTS chk_request_hs;
ALTER TABLE tradeops.transport_requests ADD CONSTRAINT chk_request_hs CHECK (hs_code IS NULL OR hs_code ~ '^[0-9]{4,10}$');

DROP FUNCTION IF EXISTS tradeops.transport_open_requests();
CREATE FUNCTION tradeops.transport_open_requests() RETURNS TABLE (id uuid, kind text, service text, pickup_city text, pickup_country char, deliver_to text, cargo_description text, weight_kg numeric, container_type text, container_count integer, truck_type text, ready_date date, customs_side text, customs_country char, hs_code text, created_at timestamptz) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = tradeops, pg_temp AS $$ SELECT r.id, r.kind, r.service, r.pickup_city, r.pickup_country, r.deliver_to, r.cargo_description, r.weight_kg, r.container_type, r.container_count, r.truck_type, r.ready_date, r.customs_side, r.customs_country, r.hs_code, r.created_at FROM tradeops.transport_requests r WHERE r.status = 'open' AND r.target_org_id IS NULL AND (r.ready_date IS NULL OR r.ready_date >= current_date) ORDER BY r.created_at DESC LIMIT 200 $$;
REVOKE ALL ON FUNCTION tradeops.transport_open_requests() FROM PUBLIC;
