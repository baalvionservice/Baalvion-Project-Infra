# admin-service — database least privilege

**For:** the owner and whoever administers the production server and database.
**Date:** 2 December 2026. **Status: prepared and tested on a local PC only. Nothing was run on,
read from or changed on the production database.**

## 1. Is the live application role a superuser?

**Not determined.** The live database has not been inspected. It needs your approval (§2).

What the repository says, which is **not** evidence about the server:

| Repository fact | What it would mean if the server matches |
|---|---|
| `deploy/stack/docker-compose.data.yml` creates the database with `POSTGRES_USER: baalvion_app` | `baalvion_app` is the first ("bootstrap") superuser |
| `deploy/stack/docker-compose.app.yml` passes one `DB_USER` / `DB_PASSWORD` to the services | every service would connect with that account |
| `deploy/consolidated/sql/payments-bootstrap.sql` creates `baalvion_app` as an ordinary role | on a database set up that way it is **not** a superuser, and then the support desk refuses to run (503) |
| `deploy/stack/docker-compose.extra.yml` mounts a `platform.config.js` that exists only on the server | per-service settings there may differ from anything in the repository |

The two set-ups lead to opposite results, so only a look at the server settles it.

**Verified locally:** PostgreSQL 16 refuses to remove `SUPERUSER` from the bootstrap role
(`The bootstrap user must have the SUPERUSER attribute`). If the server matches the compose file,
`baalvion_app` **cannot be demoted**. The fix is a new restricted role.

## 2. The live check (read-only; run only after you approve it)

[`privilege-check.sql`](../../Backend/services/platform/admin-service/scripts/db/privilege-check.sql)
runs inside a read-only transaction that is rolled back. It lists roles and their elevated
attributes, role memberships, who is connected now, table owners, missing tables and the type of
the account-id columns. It prints no passwords and no application data.

From the repository root, in Git Bash:

```bash
ssh baalvion-prod "docker exec -i baalvion-postgres sh -c 'psql -X -U \$POSTGRES_USER -d \$POSTGRES_DB'" \
  < Backend/services/platform/admin-service/scripts/db/privilege-check.sql
```

And the account name (name only) that `admin-service` is configured with:

```bash
ssh baalvion-prod "cd /opt/baalvion/stack && docker compose -f docker-compose.data.yml -f docker-compose.app.yml exec -T app-platform printenv DB_USER"
```

The SQL and the shape of the first command were tried against a local container built like the
compose file. Neither command has been run against the server; check the container name and
compose files there first.

| Result | Meaning | Next |
|---|---|---|
| The role `admin-service` uses shows `superuser = t` | R-1 is **confirmed** | §4 before real customer data, or accept the risk in writing |
| It is `baalvion_app` with `superuser = f`, `bypass_rls = f` | the desk cannot run as it (503) | §4 is **required** |
| Another role without elevated attributes | check what it owns and can read | compare with §3, then decide |
| `auth.users.id` is not `bigint` | the server differs from auth-service's migrations | stop and tell engineering |
| "Who is connected" shows a superuser from the application network | at least one service connects as superuser, whatever the settings suggest | same as the first row |

## 3. Target configuration

A role used **only by `admin-service`**, with no elevated attribute, no membership of other roles
and no ownership. It is created by you; its rights come from
[`admin-least-privilege.sql`](../../Backend/services/platform/admin-service/scripts/db/admin-least-privilege.sql),
which is the exact, readable list.

| Area | Rights |
|---|---|
| `admin` (this service's own tables) | read, insert, update; delete only on the tables the code deletes from. Support history: read and insert only |
| `auth.users` | read all columns **except** password hash, MFA secrets and recovery codes; change only name, avatar, status |
| `auth.sessions`, `auth.refresh_tokens` | read without the CSRF token and token hash; change only `revoked_at` |
| `auth.organizations`, `team_members`, `business_grants` | the console's existing management actions |
| `auth.audit_logs` | read and insert only |
| `billing`, `staff`, `orders`, `commerce` | only the tables the console reads or edits, where they exist |
| Everything else, including OAuth clients, API keys, one-time codes | none |

The service is configured with three settings (server `.env`, never the repository):

| Variable | Value |
|---|---|
| `ADMIN_DB_USER` | the new role's name |
| `ADMIN_DB_PASSWORD` | its password; **you** create it and keep it in the Credentials folder |
| `DB_SELF_PROVISION` | `false` |

With none of them set the service behaves as before. Setting only one of the first two stops the
service at start-up instead of silently using the shared account. `DB_SELF_PROVISION=false` is
needed because several modules create their tables on first use, and PostgreSQL refuses that to a
restricted role even when the table exists.

**Row-level security.** The grant script sets `app.tenant_bypass = on` for this role in this
database. Without it, existing policies would hide other organisations' sessions, members and audit
rows from the platform console and reject its audit entries. So row-level security does **not**
limit this role; the table and column grants do.

## 4. Migration plan (each step needs your approval; none has been done)

| # | Step | Check before moving on |
|---|---|---|
| 0 | Live check (§2) | result written down |
| 1 | Rehearse steps 2–6 on a **restored copy** of production | console pages and a test ticket work; no `permission denied` in the log |
| 2 | Verified full backup ([PILOT_LAUNCH.md](PILOT_LAUNCH.md) §4) | restore list readable |
| 3 | Release the new backend image **without** the three settings; run the support migration | desk works as before |
| 4 | Create the missing tables as owner: `node scripts/provisionSchemas.js --apply --confirm-database <db>` in the `app-platform` container | `all self-provisioned tables present` |
| 5 | As a superuser, in `psql`: `CREATE ROLE <role> LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;` then `\password <role>`; then run the grant script with `-v app_role=<role>` | ends with `COMMIT`; read any `skipped` notices |
| 6 | Add the three settings to the server `.env`; recreate `app-platform` only (it also runs the CMS and other services) | "Who is connected" shows the new role for `admin-service`; walk through every console section; watch the log |

**Rollback** of step 6: remove the three settings and recreate `app-platform`. No data changes.
The role can stay; to remove it: `DROP OWNED BY <role>; DROP ROLE <role>;` (it owns nothing).

**Every later release:** run `provisionSchemas.js --apply` (and `migrateSupport.js` when the desk's
schema changes) as owner **before** starting the new code, and re-run the grant script when a table
was added. A new table that is missing from the grant script will fail with `permission denied`.

**Afterwards, as a separate project:** give each other service its own role, tested the same way
(turning superuser off makes row-level security start applying to them), then change the
`baalvion_app` password and stop giving it to any application.

## 5. What this does not protect against

* **Code execution in `app-platform`.** `admin-service` shares that container, operating-system user
  and `.env` with other services. Someone who can run code there, or read the environment, can still
  obtain the shared `DB_PASSWORD`; the new password is likewise visible to every container that
  loads the `.env`. The role limits **SQL injection and application bugs** in `admin-service`.
  Closing the rest needs separate containers or separate secrets, and no superuser password in any
  application's environment.
* **What the console legitimately does.** An attacker with this role's SQL access could still read
  tickets, customer and user details, change organisation memberships, grant business access and
  suspend users. It cannot set `platform_admin`, read password or MFA secrets, change or delete
  history, change the schema, or reach the database server's files and shell.
* **Other databases** on the same PostgreSQL server keep whatever access they give to every role.

## 6. Evidence, and its limits

`node Backend/services/platform/admin-service/scripts/staging/least-privilege.js` (needs Docker):
**36 of 36 checks passed.** It builds the database from auth-service's own migrations, serves the
same 139 API requests once as the superuser and once as the restricted role (with `DB_USER` still
the superuser, as on a shared `.env`), and compares them.

* Every request returned the same status and list size; the console wrote the same audit actions.
* 23 forbidden actions were each refused (password hashes, `platform_admin`, history, schema
  changes, shell, files, and so on).
* 131 requests succeeded. The other 8 failed **identically as superuser**: impersonation (no
  signing key in the test), organisation suspension (not implemented), and the defects below.

**Not covered:** your data and your server's real roles and tables; the payment-events consumer,
the retention sweep and the status prober running for real (only the delete right was checked); the
console's live infrastructure panel (a restricted role cannot see other sessions' state, so "active
queries" may read lower); every query-string variant; any service other than `admin-service`.

### Defects seen in other modules (present as superuser too; not fixed here)

| Request | Observed |
|---|---|
| `POST /staff/teams` | 500 `malformed array literal` when projects are sent |
| `PUT /staff/employees/:id/permissions` | 500 `malformed array literal` |
| `POST /developer/sandboxes` | 500: the owner column is a UUID, account ids are integers |
