-- 093 down — remove transport requests and quotes.
DROP TABLE IF EXISTS tradeops.transport_quotes;
DROP TABLE IF EXISTS tradeops.transport_requests;
DROP FUNCTION IF EXISTS tradeops.transport_open_requests();
DROP FUNCTION IF EXISTS tradeops.transport_partner_involved(uuid, text);
DROP FUNCTION IF EXISTS tradeops.transport_request_owner(uuid);
