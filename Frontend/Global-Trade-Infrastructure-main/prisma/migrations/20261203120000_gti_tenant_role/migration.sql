-- Dedicated restricted role for tenant-scoped work (withTenant in src/server/db/prisma.ts).
--
-- withTenant switches to this role with SET LOCAL ROLE for the length of one
-- transaction. Because the role is not a superuser, cannot bypass row-level
-- security and owns no tables, the FORCE RLS tenant_isolation policies apply to
-- every statement it runs, whatever role the connection itself logged in as.
--
-- Grants are made in the schema this migration runs in (current_schema()), so
-- they follow the database's configured schema instead of assuming "public".

DO $role$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'gti_tenant') THEN
    CREATE ROLE gti_tenant NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END
$role$;

-- Fail loudly if a role with this name already exists with powers that would
-- defeat row-level security.
DO $check$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'gti_tenant' AND (rolsuper OR rolbypassrls)) THEN
    RAISE EXCEPTION 'gti_tenant must not be a superuser or bypass row-level security';
  END IF;
END
$check$;

DO $grants$
DECLARE
  s text := current_schema();
BEGIN
  EXECUTE format('GRANT USAGE ON SCHEMA %I TO gti_tenant', s);
  EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %I TO gti_tenant', s);
  EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA %I TO gti_tenant', s);
  -- Tables created by later migrations (run by the same role) are covered too.
  EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO gti_tenant', s);
  EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I GRANT USAGE, SELECT ON SEQUENCES TO gti_tenant', s);
END
$grants$;

-- SET ROLE requires membership unless the session is a superuser. Granting it to
-- the migrating role keeps withTenant working where the app logs in as a
-- non-superuser owner.
DO $member$
BEGIN
  IF NOT (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) THEN
    EXECUTE format('GRANT gti_tenant TO %I', current_user);
  END IF;
END
$member$;
