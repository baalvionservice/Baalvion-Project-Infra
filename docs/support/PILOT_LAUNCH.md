# Support desk — single-website pilot

**For:** the owner, whoever releases to the server, the support lead.
**Status (2 December 2026): not launched.** Nothing here has been done on the live server. Every
box below is open. Commands marked *(live)* were written from the repository and have **not** been
run on the server; check them against the server before use.

Related, not repeated here: [MIGRATION_RUNBOOK.md](MIGRATION_RUNBOOK.md) ·
[SETUP_NEW_SITE.md](SETUP_NEW_SITE.md) · [FIRST_SUPPORT_EMPLOYEE.md](FIRST_SUPPORT_EMPLOYEE.md) ·
[SECURITY_REVIEW.md](SECURITY_REVIEW.md) · [TEST_REPORT.md](TEST_REPORT.md) ·
release rules in `docs/TEAM_WORKFLOW.md` and
`docs/operations/vps-health-and-safe-deploy-runbook.md`.

## 0. Decisions and actions only you can take

**Decided by the owner on 2 December 2026:** one Baalvion website first; no inbound email in the
first pilot; a monitored support mailbox with a named support operator; customer links stay at 7 days
**provisionally**; `platform_admin` held by as few people as possible; **approved:** customers must
open the emailed link before they can read staff replies or the conversation history.

| # | What | Needed for | Your answer |
|---|---|---|---|
| O-1 | Decided: one Baalvion website. **Which one** | everything | [ ] |
| O-2 | Decided: monitored mailbox, named operator. **The address and the person** | replies by email | [ ] |
| O-3 | Approve pushing the branch, opening and merging the pull request | release | [ ] |
| O-4 | Approve the release to the server, and the production migration (two separate approvals) | release | [ ] |
| O-5 | **SES**: confirm production access and a verified sending identity; provide or authorise use of the credentials from the Credentials folder | real email | [ ] |
| O-6 | Generate `SUPPORT_TOKEN_SECRET` and `SUPPORT_INBOUND_SECRET`; save both in the Credentials folder | intake, inbound | [ ] |
| O-7 | Decided: as few as possible. **Who**, with MFA confirmed for each | switching the site on | [ ] |
| O-8 | Link lifetime: 7 days **provisionally**. Final value, with the lawyer ([LINK_EXPIRY.md](LINK_EXPIRY.md)) | legal | provisional: 7 days |
| O-9 | Privacy notice wording, retention, lawful basis ([LEGAL_EVIDENCE_PACK.md](LEGAL_EVIDENCE_PACK.md) F.2) | legal | [ ] |
| O-10 | Support hours, response targets (optional; none are applied unless you set them) | service promise | [ ] |
| O-11 | Handbook blanks: identity check, prohibited data, escalation contacts | staff | [ ] |
| O-12 | Inbound email in the first pilot | scope | **No** (decided) |
| O-13 | Approve the **read-only** live database check; then approve the restricted role, or accept the current one in writing ([DATABASE_LEAST_PRIVILEGE.md](DATABASE_LEAST_PRIVILEGE.md)) | security | [ ] |
| O-14 | Commission an independent security review, and decide whether it must finish before the pilot | security | [ ] |
| O-15 | Fix the two DMARC records on `baalvion.com` (§3) | deliverability | [ ] |

## 1. Release checklist

- [ ] Branch pushed, pull request reviewed by someone other than its author, merged (O-3).
- [ ] On the PC that builds: `node --test test/` in `admin-service` passes with the two database variables set ([TEST_REPORT.md](TEST_REPORT.md) §1).
- [ ] Build the backend image **off the server** (never build on the box), from a clean checkout of `main`.
- [ ] Run the local staging verification on that exact image: `node Backend/services/platform/admin-service/scripts/staging/verify.js` → 0 failed.
- [ ] Check what else is in the image: `git log <commit running now>..main -- Backend/`. A new backend image ships **every** merged backend change to `app-platform`, not only the support desk.
- [ ] *(live)* Tag the running image for rollback before loading the new one: `docker tag baalvion-backend:local baalvion-backend:pre-support`.
- [ ] *(live)* Snapshot containers (deploy runbook §4 step 1).
- [ ] Environment set (§2). Backup taken and checked (§4). Migration applied (§5).
- [ ] *(live)* Load the image, then `docker compose -f docker-compose.data.yml -f docker-compose.app.yml up -d --no-deps app-platform` — one service only. `app-platform` also runs the CMS and other back-office services: expect a short interruption of all of them.
- [ ] Build and release the admin console (`admin-web`) the same way; without it there is no staff screen.
- [ ] Diff the container snapshot: only the services you meant to touch changed.
- [ ] Smoke tests (§9, P-1 to P-3).
- [ ] Switch on **only** the pilot website ([SETUP_NEW_SITE.md](SETUP_NEW_SITE.md)).

**No gateway change is needed.** The repository's Caddy route
`admin.baalvion.com/api-bff/platform/admin/*` already forwards to `admin-service` (confirmed on the
live host on 2 December 2026: `/health` answered 200). After release the public base is
`https://admin.baalvion.com/api-bff/platform/admin/v1/support/public`. A separate public hostname
is optional and is your choice.

## 2. Environment variables (names only; values never go in the repository)

On the server's stack `.env`, which `app-platform` loads.

| Variable | Pilot value | Check |
|---|---|---|
| `SUPPORT_TOKEN_SECRET` | new random, ≥ 32 characters (O-6) | [ ] |
| `SUPPORT_INBOUND_SECRET` | **leave unset** for the first pilot (the endpoint then refuses) | [ ] |
| `TRUST_PROXY_HOPS` | `1` while Caddy is the only proxy (live DNS pointed straight at the server on 2 December 2026). If a CDN is put in front, this and Caddy's `trusted_proxies` must both change | [ ] |
| `SUPPORT_LINK_TTL_HOURS` | unset = 168 (7 days, provisional) | [ ] |
| `ADMIN_DB_USER`, `ADMIN_DB_PASSWORD`, `DB_SELF_PROVISION` | only when moving to the restricted role, after the first release ([DATABASE_LEAST_PRIVILEGE.md](DATABASE_LEAST_PRIVILEGE.md) §4) | [ ] |
| `SUPPORT_SLA_HOURS_JSON`, `SUPPORT_SLA_SWEEP_MS`, `SUPPORT_SLA_AUTO_ESCALATE` | only if O-10 sets targets; sweep ≥ 60000 | [ ] |
| `SUPPORT_INTAKE_PER_EMAIL_HOURLY` | unset (5) | [ ] |
| `AWS_REGION`, and `AWS_ACCESS_KEY_ID` + `AWS_SECRET_ACCESS_KEY` (or `SES_USE_INSTANCE_ROLE=true`) | SES (O-5). Without them mail goes to a local SMTP port and **fails** | [ ] |
| `SES_FROM_SUPPORT` | a sender verified in SES (package default `support@baalvion.com`) | [ ] |
| `SES_CONFIGURATION_SET` | an existing set; the package default is `baalvion-production` and sends fail if it does not exist | [ ] |
| Already required, confirm present for `admin-service`: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL`, `REDIS_HOST` (session revocation is skipped without it), `JWT_PUBLIC_KEY` or `BAALVION_JWKS_URI`, `JWT_ISSUER`, `JWT_AUDIENCE`, `CORS_ORIGINS` | | [ ] |

The `.env` is shared by several services. `TRUST_PROXY_HOPS` is also read by `ai-service` and
`brand-connector-service`, whose own default is 1.

## 3. DNS and email

Observed by public DNS lookup on 2 December 2026 (nothing was changed):

* `baalvion.com` receives mail at **Zoho** (`mx.zoho.in` and others).
* It publishes **two** `_dmarc` records. Receivers ignore DMARC when there is more than one: keep exactly one.
* Its SPF record repeats one `include:`. Harmless, worth tidying.

- [ ] SES: sending identity for the domain of `SES_FROM_SUPPORT` verified, with the DKIM records **shown in the SES console** added to DNS.
- [ ] SES: production access (a sandbox account only delivers to verified addresses).
- [ ] SES: bounce and complaint notifications go somewhere a person reads.
- [ ] One `_dmarc` record per sending domain.
- [ ] Pilot brand's support address exists as a **real, monitored mailbox**. Outgoing mail uses it as Reply-To and says "Reply to this email to add to it".
- [ ] Pilot site's Content-Security-Policy, if any: `script-src` and `connect-src` allow `https://admin.baalvion.com`; `style-src` allows `'unsafe-inline'` (the widget adds one style block).
- [ ] Load the widget **before** analytics scripts on the pilot site, so the link token is removed from the address before they read it.
- [ ] Send a test message to an outside mailbox (Gmail and Outlook): arrives, not in spam, DKIM and DMARC pass in the headers.

**Inbound email into the desk is not available yet.** The webhook is built and tested, but nothing
converts a real mailbox into webhook calls (see [TEST_REPORT.md](TEST_REPORT.md) §6). For a pilot
without it: leave `SUPPORT_INBOUND_SECRET` unset, and a named person copies mailbox replies into
the ticket. Customers can still reply online through their emailed link.
A forwarder must report a **DMARC** result; SPF and DKIM results alone are not accepted.

## 4. Backup (before the migration and before the release)

- [ ] *(live)* `docker exec baalvion-postgres pg_dump -U <db user> -Fc <db name> > full-<date>.dump`
- [ ] *(live)* Check it: `docker exec -i baalvion-postgres pg_restore --list < full-<date>.dump | head`
- [ ] Restore it into a scratch database on a copy and compare row counts. (The procedure is proven locally on test data, **not** on your data.)
- [ ] Copy off the server, access-controlled: it contains personal data.

## 5. Database migration

- [ ] *(live, read-only, needs your approval)* Run the database privilege check ([DATABASE_LEAST_PRIVILEGE.md](DATABASE_LEAST_PRIVILEGE.md) §2) **before** anything else here. It also confirms that `auth.users.id` is `bigint`.
- [ ] *(live, read-only)* `docker compose … exec -w /app/Backend/services/platform/admin-service app-platform node scripts/migrateSupport.js --status` (with the new image). Note the **Role** line.
  * `superuser=true`: the desk works, but row-level security and the history protection do not restrain the service itself (SECURITY_REVIEW R-1).
  * Exit code 3 / `Role PROBLEM`: stop. The desk cannot run as this role.
- [ ] Rehearse on a restored copy: `--dry-run`, `--apply`, `--status`.
- [ ] *(live)* `--dry-run`, then, with your approval (O-4), `--apply --confirm-database <name>`.
- [ ] Verify as in MIGRATION_RUNBOOK §4.
- [ ] Restricted role (O-13): follow [DATABASE_LEAST_PRIVILEGE.md](DATABASE_LEAST_PRIVILEGE.md) §4, which covers all of `admin-service`.

## 6. Rollback

| Problem | Action | Data |
|---|---|---|
| Desk misbehaves | Console → Support → Sites → switch the pilot site off. Widget disappears; staff keep access | kept |
| Release breaks `app-platform` | *(live)* `docker tag baalvion-backend:pre-support baalvion-backend:local` then `up -d --no-deps app-platform` | kept; the old code ignores the new columns |
| Must remove the schema | MIGRATION_RUNBOOK §5 level B (destructive) | multi-brand data lost |
| Data damaged | MIGRATION_RUNBOOK §5 level C (restore) | everything after the backup lost |
| Link or secret leaked | One ticket: **Revoke links**. All: replace `SUPPORT_TOKEN_SECRET`, restart | all old links die |

Note: the previous code admitted `admin` and `super_admin` to the old desk; rolling back restores that.

## 7. Monitoring and alerting

**No alert is wired for the support desk.** Until one is, someone checks by hand.

| Signal | Where | Meaning | How often in the pilot |
|---|---|---|---|
| `admin.baalvion.com/api-bff/platform/admin/health` | external uptime monitor — **set one up** | service down | continuous |
| `…/support/public/config` with the pilot's `Origin` returns `enabled: true` | same | widget would disappear | continuous |
| `support mail failed`, `[email] raw send failed` | `app-platform` logs | customer did not get mail | twice daily |
| `support.schema_not_migrated`, `support.db_role_unusable` | logs | desk down | on release |
| `support.audit_write_failed`, `support.message_id_store_failed` | logs | audit mirror or email threading gap | daily |
| `support SLA sweep` | logs | overdue tickets (only if sweep on) | daily |
| Unassigned and overdue tickets | console | customers waiting | per shift |
| Held / rejected mail: `GET /v1/support/inbound/held` | all-sites staff | inbound only | daily |
| SES bounce and complaint rate | AWS console | sender reputation | daily |
| Sudden volume, repeated `429` | logs, reports | abuse | daily |

## 8. Support team onboarding

- [ ] Handbook blanks filled (O-11); each person has read it.
- [ ] Accounts and roles created ([FIRST_SUPPORT_EMPLOYEE.md](FIRST_SUPPORT_EMPLOYEE.md)); MFA **required and enrolled** for every desk and `platform_admin` account (the desk itself does not enforce it, SECURITY_REVIEW §3.1).
- [ ] They know that to cut off a colleague at once they **suspend** them in Support → Team; revoking sessions alone leaves up to about 15 minutes.
- [ ] Each is granted **only** the pilot website.
- [ ] Each practises on staging or with their own address: reply, internal note, escalate, close, revoke links.
- [ ] They know the **Unverified sender** label: do not disclose account details or act on an account request on the strength of it.
- [ ] They know the desk does **not** issue refunds or touch payments, and where such requests go: **[fill in]**.
- [ ] Rota, mailbox owner and escalation contacts written down: **[fill in]**.

## 9. Pilot acceptance tests (run on the live pilot, with your own test addresses)

| # | Test | Pass when | Result |
|---|---|---|---|
| P-1 | `…/support/public/config` with the pilot origin; then with another origin | pilot enabled; other refused or disabled | [ ] |
| P-2 | Staff sign in: platform admin, pilot agent, a person with no desk record | first two see the desk; third refused | [ ] |
| P-3 | Agent opens Support: list, ticket, reply, note, history, **Revoke links**, "Unverified sender" label | all work in the browser (**the console has never been run in a browser with these changes**) | [ ] |
| P-4 | Submit through the widget on the real site, desktop and phone | ticket appears under the right brand | [ ] |
| P-5 | Acknowledgement arrives (Gmail and Outlook), contains nothing you typed, link works | yes | [ ] |
| P-6 | Before opening the email link, "View this request" in the browser | shows your message, **not** staff replies | [ ] |
| P-7 | Agent replies; open the emailed link | reply visible; token gone from the address bar | [ ] |
| P-8 | Reply online; then resolve; rate from the feedback email; rate again | reopens; one rating accepted | [ ] |
| P-9 | **Revoke links**, then open the old link | "no longer valid" | [ ] |
| P-10 | Reply to the email | reaches the monitored mailbox; the named operator sees it | [ ] |
| P-11 | Agent of no other brand; try the pilot ticket as a differently scoped user | not visible | [ ] |
| P-12 | Submit 11 times in a minute from one network; submit from a second network | first is limited, second is not | [ ] |
| P-13 | Search `app-platform` logs for your test address and message text | not present | [ ] |
| P-14 | Suspend the test agent while signed in | next click refused | [ ] |

**Pilot exit** (agree before starting): length **[ ]**, and what would stop it — any cross-brand
visibility, any lost or misdirected message, any unexplained access — stop and switch the site off.

## 10. Incident response

| Step | Action |
|---|---|
| 1. Contain | Switch the site off (Support → Sites). Suspend an account (Support → Team; immediate). Revoke a ticket's links. Replace `SUPPORT_TOKEN_SECRET` / `SUPPORT_INBOUND_SECRET`. Last resort: roll back (§6) |
| 2. Preserve | Copy `app-platform` and Caddy logs before any restart or recreate; take a database dump; export `admin.support_activity` |
| 3. Establish | Which tickets, which brand, which people, since when: `support_activity` (append-only), `auth.audit_logs`, SES event history |
| 4. Tell | Owner: **[contact]**. Technical: **[contact]**. Lawyer — breach notification duties and deadlines are legal decisions: **[contact]** |
| 5. Recover and record | Fix, test on a copy, release; write down timeline, cause, data affected, notifications made |

| Scenario | First move |
|---|---|
| A customer sees someone else's data | Switch site off; revoke links on affected tickets |
| Wrong staff member sees a brand | Suspend; check `agent.granted` entries |
| Desk sends spam | Switch site off; check intake volume and SES |
| Mail not arriving | SES console; log lines in §7; tell customers by the mailbox |
| Secret exposed | Replace it; restart `app-platform` |
