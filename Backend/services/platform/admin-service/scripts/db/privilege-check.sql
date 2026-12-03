-- READ-ONLY: what can the database roles on this server do? Changes nothing (read-only
-- transaction, rolled back) and prints no passwords or application data.
--   psql -X -U <admin user> -d <database> < privilege-check.sql
\set ON_ERROR_STOP on
\pset pager off
BEGIN TRANSACTION READ ONLY;

\echo '== server =='
SELECT current_database() AS database, current_user AS inspected_as,
       current_setting('server_version') AS version;

\echo '== roles that can log in, or have elevated attributes =='
SELECT rolname, rolcanlogin AS login, rolsuper AS superuser, rolbypassrls AS bypass_rls,
       rolcreaterole AS create_role, rolcreatedb AS create_db, rolreplication AS replication,
       (oid = 10) AS bootstrap_role
  FROM pg_roles
 WHERE rolname !~ '^pg_' AND (rolcanlogin OR rolsuper OR rolbypassrls)
 ORDER BY rolname;

\echo '== role memberships =='
SELECT m.rolname AS member, r.rolname AS member_of
  FROM pg_auth_members am
  JOIN pg_roles r ON r.oid = am.roleid
  JOIN pg_roles m ON m.oid = am.member
 WHERE m.rolname !~ '^pg_'
 ORDER BY 1, 2;

\echo '== who is connected right now =='
SELECT a.usename AS role, r.rolsuper AS superuser, a.datname AS database,
       coalesce(host(a.client_addr), 'local') AS from_address, count(*) AS connections
  FROM pg_stat_activity a JOIN pg_roles r ON r.rolname = a.usename
 WHERE a.pid <> pg_backend_pid()
 GROUP BY 1, 2, 3, 4 ORDER BY 1, 3, 4;

\echo '== table owners in this database =='
SELECT schemaname AS schema, tableowner AS owner, count(*) AS tables,
       count(*) FILTER (WHERE rowsecurity) AS with_row_security
  FROM pg_tables
 WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
 GROUP BY 1, 2 ORDER BY 1, 2;

\echo '== tables admin-service uses that are missing =='
SELECT t AS missing
  FROM unnest(ARRAY['admin.feature_flags','admin.analytics_cache','admin.ai_agents','admin.ai_prompts',
    'admin.ai_inference_jobs','admin.ai_model_overrides','admin.dev_webhooks','admin.dev_webhook_deliveries',
    'admin.dev_sandboxes','admin.payment_records','admin.payment_stream_offsets','admin.parties',
    'admin.party_keys','admin.party_review_queue','admin.site_visitors','admin.probe_state',
    'admin.probe_results','admin.status_incidents','admin.support_tickets','admin.support_agents']) AS t
 WHERE to_regclass(t) IS NULL;

\echo '== account id columns (auth.users.id decides the type; desk columns must be text after migration 010) =='
SELECT table_schema || '.' || table_name AS "table", column_name AS "column", data_type
  FROM information_schema.columns
 WHERE (table_schema, table_name, column_name) IN (('auth','users','id'), ('admin','support_tickets','requester_user_id'),
       ('admin','support_tickets','assignee_id'), ('admin','support_messages','author_id'), ('admin','support_agents','user_id'))
 ORDER BY 1, 2;

ROLLBACK;
