-- 097 — A trade agent can be listed as a company. Customs brokers register as trade agents, and the
-- company list (trade.organizations) had no value for that type, so they could never be found, invited
-- or emailed. Logistics companies keep using the existing 'carrier' value.
ALTER TYPE trade.enum_organizations_type ADD VALUE IF NOT EXISTS 'trade_agent';
