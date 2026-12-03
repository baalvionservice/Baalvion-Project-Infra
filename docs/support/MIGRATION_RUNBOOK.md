# Support desk — database migration runbook

**For:** whoever holds the database credentials and deploys `admin-service` (operator / DBA).
**Status:** written and tested locally. **Nothing has been run against any shared or production
database.** Every step below is yours to run, deliberately.

## 0. What changed, and what did not

* The service **no longer changes the database while serving requests**. Before, the first support
  API call after a deploy created and altered tables by itself. Now, if the schema is missing,
  every desk call answers **HTTP 503 `SUPPORT_SCHEMA_NOT_MIGRATED`** and logs
  `support.schema_not_migrated`. Nothing is created. (Other admin-service modules — feature flags,
  analytics, developer, AI and others — still self-provision unless `DB_SELF_PROVISION=false`;
  [DATABASE_LEAST_PRIVILEGE.md](DATABASE_LEAST_PRIVILEGE.md).)
* The only thing that changes the schema is the command below. It never runs by itself, not on
  start-up, not from a timer, not from the API.

```bash
cd Backend/services/platform/admin-service
node scripts/migrateSupport.js --status                                  # read-only
node scripts/migrateSupport.js --dry-run                                 # runs it, then rolls back
node scripts/migrateSupport.js --apply --confirm-database <db name>      # applies, all-or-nothing
node scripts/migrateSupport.js --grant-to <role> --confirm-database <db name>  # only for a runtime role that does not own the tables
node scripts/migrateSupport.js --rollback --confirm-database <db name> --i-have-a-backup   # destructive
# same thing through pnpm:  pnpm --filter admin-service run migrate:support --status
```

Connection: `DATABASE_URL`, or `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` and `DB_PASSWORD` (there
is no default password). The credentials live in the owner's Credentials folder; set them in your
own shell for the duration of the run and **never paste them into tickets, chat or commits**.
The account needs rights to create tables, columns, indexes, a sequence, a function and triggers
in schema `admin`.

## 1. What the migration does

It applies `migrations/003_support.sql` (the original tables; `IF NOT EXISTS`, so a no-op where
they exist) and then `migrations/010_support_multibrand.sql`, in **one transaction**:

* adds columns to `support_tickets` (`site_id`, `source_host`, `requester_email_norm`,
  `escalation_level`, `escalated_to_role`, `escalated_at`, `closed_at`, `last_customer_message_at`,
  `anonymized_at`, `access_epoch`), to `support_messages` (`channel`, `email_message_id`, `meta`)
  and to `support_macros` (`site_id`);
* creates `support_agents`, `support_agent_sites`, `support_site_settings`, `support_activity`
  (with its UPDATE/DELETE/TRUNCATE-blocking triggers), `support_feedback`,
  `support_inbound_emails`, and the sequence `support_ticket_seq`;
* back-fills `requester_email_norm` from the existing address;
* changes three account-id columns of the old tables (`support_tickets.requester_user_id`,
  `support_tickets.assignee_id`, `support_messages.author_id`) from `UUID` to `TEXT`, because
  `auth.users.id` is a `BIGINT`. Existing values are kept exactly. PostgreSQL rewrites those two
  tables to do it, under an exclusive lock for the duration.

Properties (each verified by `test/supportMigration.test.js` on an old-format database):

| Property | Meaning |
|---|---|
| **No data removed** | No column or table is dropped. Existing tickets and messages are kept; only the type of the three id columns changes. |
| **Old tickets stay safe** | They get no website (`site_id` NULL) and are visible only to *all-websites* staff — never to a website-scoped agent. |
| **Idempotent** | Running it twice is harmless; the second run changes nothing. |
| **All-or-nothing** | A failure part-way rolls everything back. The test forces a failure after the first columns were added and shows the database is unchanged. |
| **Does not queue behind traffic** | `lock_timeout` is 5 s. If a table is busy the command fails (and rolls back) after about five seconds instead of blocking readers. Re-run at a quieter moment. |
| **Cannot hit the wrong database** | `--apply` requires `--confirm-database <name>` to equal the database it connected to. |
| **Previous code keeps working** | The new columns have defaults and the old code reads and writes the text columns as before. Order of deploy is therefore not critical (see §4). This was checked by reading the old queries and by the rig's rollback section, not by running the old build. |

Rehearsed locally on test data with the production image (TEST_REPORT.md §3): fresh and existing
database, dry run, apply, backup, restore, rollback. **Not** rehearsed on a copy of your data.

## 2. Before you start

1. **Decide the target.** Do **staging first**, with a copy of production data if you can.
2. **Check the database role.** `--status` prints it. A non-superuser `baalvion_app` cannot use the
   desk (exit code 3; `--apply` refuses; the service answers 503). A superuser works but is not
   restrained by row-level security or the history protection (`SECURITY_REVIEW.md` R-1). For a
   separate runtime role covering all of `admin-service`, follow
   [DATABASE_LEAST_PRIVILEGE.md](DATABASE_LEAST_PRIVILEGE.md) (`--grant-to` covers the desk's tables only).
3. **Pick a quiet time.** The locks are brief (milliseconds for a table of normal size), but there
   is no reason to take them at peak.
4. **Tell the support staff** the desk may be unavailable for a few minutes.

## 3. Backup (do not skip)

Take **both**, and keep them somewhere access-controlled — they contain customer data:

```bash
# a) the support data alone (fast to restore)
pg_dump --format=custom --schema=admin --file=admin-schema-$(date +%Y%m%d-%H%M).dump  "<connection>"
# b) the whole database (if your policy / provider snapshot does not already cover it)
pg_dump --format=custom --file=full-$(date +%Y%m%d-%H%M).dump "<connection>"
```

Then **prove the backup is usable**:

```bash
pg_restore --list admin-schema-*.dump | head        # lists tables; fails on a corrupt file
```

and record these numbers, to compare afterwards:

```sql
SELECT (SELECT count(*) FROM admin.support_tickets)  AS tickets,
       (SELECT count(*) FROM admin.support_messages) AS messages,
       (SELECT count(*) FROM admin.support_macros)   AS macros;
```

A managed-database snapshot taken just before is a perfectly good alternative to `pg_dump`
**provided you know how to restore it**; note the snapshot id in your change record.

## 4. Apply

```bash
node scripts/migrateSupport.js --status
#   "NOT MIGRATED. Missing: ..."  (exit 2) — expected the first time
node scripts/migrateSupport.js --dry-run
#   "Dry run OK ... Nothing was changed (rolled back)."
node scripts/migrateSupport.js --apply --confirm-database <the database name printed by --status>
#   "Applied. Previously missing: N object(s)."
node scripts/migrateSupport.js --status
#   "Support schema: READY"  (exit 0)
```

Then deploy the new `admin-service` build. (If the new code is deployed *first*, the desk simply
answers 503 until the command has been run; nothing breaks and nothing is created.)

**Verify:**

```sql
-- counts equal the numbers you recorded in §3
SELECT count(*) FROM admin.support_tickets;
-- an old ticket: no website, email normalised, no escalation
SELECT ticket_number, site_id, requester_email_norm, escalation_level, access_epoch
  FROM admin.support_tickets ORDER BY created_at LIMIT 3;
-- the history is protected
INSERT INTO admin.support_activity (actor_type, action) VALUES ('system', 'migration-check');
DELETE FROM admin.support_activity WHERE action = 'migration-check';   -- must FAIL: "append-only"
```

Finally sign in to the console as a platform administrator, open **Support**, and check that the
page loads and shows your old tickets (as "all websites" staff).

## 5. Rollback — three levels, least destructive first

**Level A — roll back the code only (normally enough).** Redeploy the previous `admin-service`
build. The migrated schema is additive and stays; the previous code ignores what it does not know
and the new columns have defaults. **No data is lost.** Choose this first.

**Level B — remove the multi-brand schema.** Only if you must return to the exact old structure.
This **permanently deletes** the staff roster, per-website settings, the activity history, ratings,
the inbound-mail ledger, and which website each ticket belongs to. Tickets and messages themselves
are kept (their id columns stay `TEXT`). Redeploy the previous code first, **export what you need to keep** (for example the
history: `\copy admin.support_activity TO 'support_activity.csv' CSV HEADER`), confirm the backup
from §3, then:

```bash
node scripts/migrateSupport.js --rollback --confirm-database <db name> --i-have-a-backup
node scripts/migrateSupport.js --status        # now reports NOT MIGRATED
```

It is transactional too (a failure leaves the schema unchanged). The migration can be applied again
afterwards, but the deleted data cannot be recovered except from the backup.

**Level C — restore from backup.** For a failure that corrupted data (not expected: the migration
removes no data). Stop `admin-service`; restore the `admin` schema dump
(`pg_restore --clean --if-exists --schema=admin --dbname=<db> admin-schema-….dump`) or the
provider snapshot; redeploy the previous code. **Everything written after the backup is lost**,
including tickets customers filed in the meantime — compare timestamps and tell the support team.

## 6. If something goes wrong

| Symptom | Meaning | Do |
|---|---|---|
| `Refusing: pass --confirm-database …` | The database you are connected to is not the one you named | Check `DATABASE_URL`; you were about to touch the wrong database |
| `lock timeout` / `canceling statement` | A table was busy for more than 5 s | Nothing changed; retry later |
| `permission denied` / `must be owner` | The account cannot change schema `admin` | Use the table owner; nothing changed |
| Desk answers 503 `SUPPORT_SCHEMA_NOT_MIGRATED` | The command has not been run (or was run on another database) | `--status` against the database the service uses |
| Desk loads but is empty | The signed-in person has no website granted | Support → Team |
| Desk answers 503 `SUPPORT_DB_ROLE_UNUSABLE` | Blocked database role | §2 |

## 7. Record it

Write down: who ran it, when, which database, the backup file names/snapshot id and where they
are kept, the `--status` output before and after, and the counts from §3 and §4. That record is
part of the evidence pack for a lawyer or auditor.
