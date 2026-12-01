-- The database account ai-service should run as: it can read and write rows in its own schema
-- and nothing else. Migrations keep running as the owner of the schema.
--
--   psql -v role=ai_app -v schema=ai -v password="$AI_DB_PASSWORD" -f db/roles.sql
--
-- Run it again after a migration that adds tables is not needed: default privileges cover them,
-- as long as the same owner runs this script and the migrations.
\set ON_ERROR_STOP on

CREATE ROLE :"role" LOGIN PASSWORD :'password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;

GRANT USAGE ON SCHEMA :"schema" TO :"role";
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA :"schema" TO :"role";
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA :"schema" TO :"role";
ALTER DEFAULT PRIVILEGES IN SCHEMA :"schema" GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"role";
ALTER DEFAULT PRIVILEGES IN SCHEMA :"schema" GRANT USAGE, SELECT ON SEQUENCES TO :"role";

-- Append-only records: a trigger already refuses changes; the account cannot attempt them either.
REVOKE UPDATE, DELETE, TRUNCATE ON :"schema".credit_ledger, :"schema".audit_logs, :"schema".provider_authorizations FROM :"role";
REVOKE INSERT, UPDATE, DELETE ON :"schema".schema_migrations FROM :"role";

-- With PAYMENT_SPINE=true the worker also writes the shared payment state. Uncomment after the
-- payment-consistency migrations have run:
--   GRANT USAGE ON SCHEMA pcl TO :"role";
--   GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA pcl TO :"role";
--   GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA pcl TO :"role";
