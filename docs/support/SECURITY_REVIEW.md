# Support desk — security review

**For:** the owner, engineers, and (for the residual risks) legal counsel.
**Date:** 2 December 2026. **Scope:** roles and website isolation, inbound email, public ticket
submission, attachments, exports, customer-data erasure, activity history, customer links,
database migration.
**Limit of this review:** it was done by the author of the code, by reading it and by tests against
a local PostgreSQL. **It is not an independent security review or a penetration test**, and
nothing was assessed in a deployed environment.

Severity is the author's judgement of the effect if it had shipped.

## 1. Found and fixed

| ID | Area | Severity | Finding | Fix | Proved by (test) |
|---|---|---|---|---|---|
| A-1 | Roles | **High** | A token carrying `super_admin` was treated as full access to every website. `super_admin` is also a legacy organisation-membership value that auth-service itself notes "may be tenant-scoped" | Only the explicit global platform role `platform_admin` is implicit full access. Everyone else needs a support-staff record with a website scope | `permissions: legacy and look-alike token roles never widen a scoped agent or open the desk`; `permissions: requireSupport middleware…` |
| I-1 | Inbound email | **High** | A message with a forged `From:` and no authentication result could be added to a customer's existing ticket | Joining a thread now requires a passing DMARC verdict, or SPF **and** DKIM. Otherwise a separate ticket is opened and flagged unverified | `inbound: mail without a passing sender-authentication verdict…` |
| I-2 | Inbound email | Medium | The desk auto-acknowledged unauthenticated senders: a forged `From:` could make us email a victim | No automatic reply unless the sender is verified | same |
| I-3 / P-5 | Inbound + public | Medium | The address check accepted values such as `a@x.com,b@y.com`, which mail systems read as several recipients | One plain mailbox only | `security: only one plain mailbox is accepted…` |
| I-4 | Inbound + public | Medium | Line breaks in a subject or name flowed towards outbound mail headers | All control characters collapsed | same |
| I-5 | Inbound email | Low | HTML-to-text used patterns that slow down badly on hostile input | Single linear pass, input capped | `inbound: hostile HTML is reduced to text in linear time…` |
| P-1 | Public form | Medium | The hourly per-address ceiling was per website, so one address could be sent many acknowledgements by switching websites | Ceiling counts all websites | `abuse: honeypot creates nothing…` |
| X-1 | Reports | Medium | The per-agent satisfaction average was computed over **all** websites, so a website-scoped lead saw a figure influenced by other websites | Computed from the viewer's websites only | `isolation: per-agent CSAT counts only the viewer's own brands` |
| X-2 | Exports | Medium | Anyone who could view reports, including read-only staff, could bulk-download the ticket CSV | New permission `report.export`, team lead and above | `isolation: stats, reports, CSV…`; `role matrix is pinned exactly` |
| R-1 | Erasure | Medium | The manager's free-text reason (which may name the customer) was copied into the shared platform audit log, which erasure cannot clean | Only the fact that a reason was given is recorded | `privacy: erasure clears tags and the audit mirror carries no free text` |
| R-2 | Erasure | Low | Ticket tags (staff free text) survived erasure | Cleared | same |
| R-3 | Erasure | Low | The search for the address in staff messages treated `_` and `%` as wildcards | Exact substring match | covered by the erasure tests |
| H-1 | History | Medium | `TRUNCATE` bypassed the append-only protection | A second trigger blocks it | `history: …`; migration test |
| L-1 | Customer links | **High** | Links never expired and could not be cancelled individually | Mandatory expiry; per-ticket revocation. See `LINK_EXPIRY.md` | `links: …` (2 tests) |
| M-1 | Migration | Medium | The first support request after a deploy changed the database by itself | Removed. Explicit command only. See `MIGRATION_RUNBOOK.md` | `the service never migrates…` |

## 2. Roles: what was verified

* **The legacy `support` role** (shared RBAC vocabulary in `@baalvion/auth-node`, and an old console
  menu filter) is **not an organisation-membership role auth-service can issue**: its membership
  allow-list and database constraint (`auth.team_members`, migration 005) do not contain it. The
  `support` role in ai-service is a per-business grant carried in a separate claim. Neither opens
  the desk, and tests assert it even if such a value appeared in a token.
* **`platform_support_admin`** *is* issuable (`auth.users.platform_role`). The old console route
  policy admitted it; **it now gets nothing** unless the person also has a support-staff record.
* **`admin`, `owner`** — no access. Note the previous desk admitted `admin`/`super_admin`; those
  people **lose access at deploy** unless given a support record or the platform role.
* A legacy role in the token never widens a scoped agent: scope comes only from the desk's tables.
* Every staff route names a permission; a test reads the route file and fails if one does not
  (the single exception is a signed-in customer listing their own tickets). The full matrix is
  pinned by a test.

## 3. Area by area — what remains (residual risk)

### Inbound email
| ID | Residual risk | Recommendation |
|---|---|---|
| I-6 | Authentication of the forwarder is one shared bearer secret. No body signature, timestamp or IP restriction; replay is blocked only by Message-ID de-duplication | Restrict the endpoint to the forwarder's network at the gateway; rotate the secret; choose a forwarder that can sign requests |
| I-7 | The sender-authentication verdict is **whatever the forwarder reports**. The desk cannot check it | Use a provider that supplies SPF/DKIM/DMARC results (SES receiving does) and pass them through unchanged. If it passes none, replies by email will open new tickets rather than join threads |
| I-8 | A DMARC pass proves the domain sent the mail, not which person at that domain | Normal for email support; staff must verify identity before disclosing account data |

### Public ticket submission
| ID | Residual risk | Recommendation |
|---|---|---|
| P-2 | **The web form does not verify the email address.** Whoever submits receives a working link to the ticket they created, even if they typed someone else's address; staff replies are visible to them | Staff must never disclose account data on the strength of an email address (handbook, "Who you are really talking to"). If needed, add "link only by email" or an emailed confirmation step |
| P-3 | `Origin` is **not authentication**: a non-browser client can claim any registered website. Effect: junk tickets on a brand. It cannot read anything without a valid link | Existing: honeypot, per-address and per-IP limits. Consider a bot challenge (external service — your decision) |
| P-4 | Per-IP limits only work if the service sees the customer's address. Behind a proxy all customers would share one limit | Set `TRUST_PROXY_HOPS` to the exact number of proxies when publishing the endpoints |
| P-6 | The link is briefly in the brand site's URL | Exclude `bv_token` from each site's analytics and access logs; set `Referrer-Policy: strict-origin-when-cross-origin` or stricter |
| P-7 | The per-address ceiling is count-then-insert and can be slightly exceeded by simultaneous requests; no load test was done | Accept, or add a gateway limit |

### Attachments
**Not supported anywhere**, by design: there is no upload endpoint, no storage and no malware
scanning. The public form and staff replies cannot attach files. Files on inbound email are
**discarded**; only their number is recorded (file names are not kept).
Residual: a customer may believe we received a file; staff must ask them to describe it. If
attachments are wanted, they need storage, size/type limits, scanning, access control, retention
and erasure designed together — not a small change.

### Exports
* Ticket CSV: lead and above, the viewer's websites only, **no customer names, emails or message
  text**, formula-injection neutralised, each export recorded, 50 000-row cap (silently truncates).
* Customer data export: managers and above, own websites, internal notes excluded, recorded.
  It returns personal data to the manager's browser; handling the downloaded file is procedural.
* Residual: no second-person approval and no download watermarking.

### Erasure
Managers and above, own websites, reason required, irreversible, links revoked. **It is not total**:
details a staff member typed into replies or notes (other than the address), the platform account,
email-provider records, application logs and **backups** are not touched (`LEGAL_EVIDENCE_PACK.md`
F.1.3). There is no legal-hold block and no second approver.

### Activity history
Append-only at database level (`UPDATE`, `DELETE`, `TRUNCATE` rejected), no customer contact
details, free-text reasons not copied in.
| ID | Residual risk | Recommendation (DBA; not applied) |
|---|---|---|
| H-2 | The table owner or a superuser can disable the triggers | Make the service connect as a role that does **not own** the table and `REVOKE UPDATE, DELETE, TRUNCATE ON admin.support_activity FROM <app role>`; ship the history to separate storage if stronger evidence is needed |
| H-3 | The legacy mirror (`auth.audit_logs`) is best-effort: a failed write is logged and ignored | Treat `support_activity` as the authoritative record |
| H-4 | Opening a ticket is recorded; seeing names in a list, or reading reports, is not recorded per ticket | Accept, or specify what else must be logged |

### Other
| ID | Residual risk |
|---|---|
| O-1 | The existing email package writes recipient addresses to the application log |
| O-2 | The production database role / row-level-security interaction is unverified (README #5) |
| O-3 | Console route `/support` is open to any signed-in user; the server decides who is staff. The console UI was not run in a browser |
| O-4 | Catalog schema validation and the console's own test runner were not run (dependencies not installed locally). Architecture enforcement passed |
