# Support desk — security review

**For:** the owner, engineers, and (for the residual risks) legal counsel.
**Date:** 2 December 2026 (second pass, production readiness). **Scope:** authentication and
sessions, authorization, website isolation, inbound email, customer links, CSRF and request
validation, data leakage, logs and telemetry, database permissions, public abuse, migration.
**Limit of this review:** done by the author of the code, by reading it, by automated tests, and by
a local staging rig built from the production image. **It is not an independent security review
or a penetration test**, and nothing was assessed on the live server except two harmless public
requests and public DNS records.

Severity is the author's judgement of the effect if it had shipped.

## 1. Found and fixed

### Second pass

| ID | Area | Severity | Finding | Fix | Proved by |
|---|---|---|---|---|---|
| I-9 | Inbound email | **High** | SPF **and** DKIM passes were accepted as proof of sender. Neither is tied to the `From:` address, so a forged message could join a customer's thread | Only a **DMARC** pass counts | test `inbound: mail without a passing…`; rig |
| P-8 | Customer identity | **High** | Whoever typed an address into the web form got a link showing the whole conversation, including staff replies and the real owner's own replies | Two kinds of token. The web-form one shows only what was written with it; staff replies and mailbox messages need the emailed link. Staff see **Unverified sender** | tests `identity: …`; rig; browser |
| M-2 | Migration | **High** | With row-level security already on (migration 006), the email back-fill silently updated **no rows**: old tickets would be missed by customer search, export and erasure | Back-fill declares the desk's scope | rig, existing-database section |
| M-3 | Database role | Medium | As non-superuser `baalvion_app` the desk looked empty instead of failing, and the migration "succeeded" | Service answers 503; `--status` reports it; `--apply` refuses | rig |
| P-9 | Abuse | Medium | Automatic email repeated the submitter's name and subject: anyone could send their own text and links to a stranger from our verified sender | Automatic mail contains nothing typed by the submitter | test `abuse: automatic email…` |
| G-1 | Rate limits | Medium | `TRUST_PROXY_HOPS` was never honoured (broken pattern): behind the proxy all customers would share one limit | Fixed; forged `X-Forwarded-For` shown to have no effect through Caddy | test `config: …`; rig |
| L-2 | Customer links | Medium | The token was in the URL query: visible to the brand site's server, CDN logs and `Referer` | Moved to the URL fragment, removed as soon as the widget runs | tests; browser |
| L-3 | Customer links | Medium | The token travelled in a custom header, which the proxy's logs record in full | Sent in `Authorization`, which Caddy redacts | rig, proxy log |
| G-2 | Leakage | Medium | A malformed request or a database error could put request bodies, email addresses and message text into logs and traces; malformed JSON answered 500 | Clean 400 / 413; errors logged without bodies or bound values | test `logs: a database error…`; rig |
| G-3 | Leakage | Medium | Customer addresses were written to the log and exported with telemetry | Redacted in `admin-service` | test; rig |
| W-1 | Widget | Low | The panel overflowed phone screens | Fixed | browser |

### First pass

| ID | Area | Severity | Finding | Fix |
|---|---|---|---|---|
| A-1 | Roles | **High** | `super_admin` (a legacy, possibly tenant-scoped value) was full desk access | Only the `platform_admin` platform role is implicit |
| I-1 | Inbound | **High** | Unauthenticated forged mail could join a ticket | Verification required (tightened again by I-9) |
| L-1 | Links | **High** | Links never expired and could not be cancelled | Mandatory expiry, revocation |
| I-2 | Inbound | Medium | Auto-acknowledgement to unauthenticated senders | Removed |
| I-3 / P-5 | Input | Medium | Address check accepted recipient lists | One plain mailbox |
| I-4 | Input | Medium | Line breaks could reach mail headers | Stripped |
| P-1 | Abuse | Medium | Per-address ceiling was per website | Across websites |
| X-1 / X-2 | Reports | Medium | Satisfaction figure crossed brands; read-only staff could export CSV | Scoped; `report.export` |
| R-1e–R-3e | Erasure | Medium/Low | Reason text mirrored to audit log; tags survived; wildcard search | Fixed |
| H-1 | History | Medium | `TRUNCATE` bypassed protection | Blocked |
| M-1 | Migration | Medium | First request after deploy changed the database | Explicit command only |
| I-5 | Inbound | Low | HTML-to-text slow on hostile input | Linear |

## 2. Checked and found sound

| Question | Evidence |
|---|---|
| Missing, garbage, expired, wrong-issuer, wrong-audience, foreign-key, `alg=none`, public-key-as-HMAC and impersonation tokens | all 401 in the rig |
| Revoked session (Redis JTI list) | 401 |
| CSRF | the API reads only the `Authorization` header; a token in a cookie is ignored; no CORS credentials on public routes; foreign origins get no CORS permission |
| Who can hold `platform_admin` | auth-service puts it in a token only from `auth.users.platform_role`; organisation roles that collide with platform names are rejected at issue; no API found that writes the column; machine tokens carry no roles |
| Cross-brand access | every ticket route answers 404 to another brand's agent; lists empty; explicit other-brand filter 403 |
| Suspension | effective on the next request with the same token |

### Roles that look like they should open the desk, and do not

* The **legacy `support` role** (shared RBAC vocabulary, an old console menu filter) is not an
  organisation-membership role auth-service can issue (its allow-list and the constraint in
  migration 005 do not contain it); ai-service's `support` is a per-business grant in another claim.
* **`platform_support_admin`** is issuable; the old console route policy admitted it; it now gets
  nothing without a support record.
* **`super_admin`, `admin`, `owner`** get nothing. People who relied on `admin` or `super_admin`
  for the old desk **lose access at release**.
* A token role never widens a scoped agent. Every staff route names a permission; a test reads the
  route file and pins the matrix.

## 3. Open risks

### Needs your decision (not fixed by this change)

| ID | Severity | Risk | Recommendation |
|---|---|---|---|
| R-1 | **High if confirmed** | The repository's server compose file creates `baalvion_app` as the PostgreSQL **superuser** (`POSTGRES_USER`). If the live server matches, services connect as superuser: row-level security and the append-only history do not restrain them, and any injection anywhere would reach everything. Platform-wide, older than this desk; the live role was **not** inspected | Run `migrateSupport.js --status` (read-only) to see the role. Plan a non-superuser runtime role per service; `--grant-to` and the rig show the desk working that way |
| R-2 | Medium | `admin-service` is already reachable from the internet through `admin.baalvion.com/api-bff/platform/admin/*`; after release the public support routes and the inbound webhook are too | Intended for the public routes. If no inbound forwarder, leave its secret unset; otherwise restrict that path to the forwarder at Caddy |
| R-3 | Medium | Session revocation is skipped when Redis is unavailable (platform behaviour) | Accept or change platform-wide |
| R-4 | Medium | The desk does not require MFA; a `platform_admin` token alone is full access to every brand | Enforce MFA for staff in auth-service |

### Residual, by design or untested

| ID | Risk |
|---|---|
| I-6 | The inbound forwarder is authenticated by one shared secret; no body signature or timestamp; replay blocked only by Message-ID |
| I-7 | The DMARC verdict is whatever the forwarder reports |
| I-8 | DMARC proves the domain, not the person |
| P-2 | Anyone can still **open** a ticket in another person's name and add to it; that person receives mail. Staff replies about it go to the real address |
| P-3 | `Origin` is not authentication: a program can file junk under any registered brand. No bot challenge |
| P-7 | Limits are per process and in memory (reset on restart); no overall ceiling across addresses; the per-address ceiling can be used up by a third party to block that address for an hour; slightly exceedable by simultaneous requests; no load test |
| L-4 | A live emailed link is a bearer credential: forwarding it shares the ticket |
| L-5 | The widget keeps tokens in the brand site's `localStorage`: any script on that site can read them. A script that reads the address before the widget runs sees the emailed token |
| H-2 | The table owner or a superuser can disable the history triggers (see R-1) |
| H-3 / H-4 | The legacy audit mirror is best-effort; list views and reports are not recorded per ticket |
| O-1 | Other services using `@baalvion/email` still log recipients; this change redacts only `admin-service` |
| O-3 | The console UI was type-checked, **not** run in a browser |

### Attachments, exports, erasure
Unchanged from the first pass: no attachments are accepted or stored; the CSV carries no customer
names, addresses or text; erasure is irreversible but **not total** (other details staff typed,
the platform account, email-provider records, logs and backups remain), with no legal hold and no
second approver (`LEGAL_EVIDENCE_PACK.md` F.1).

## 4. What an external reviewer should be asked to do

1. Penetration test of the deployed public routes and the console, with tenant-isolation focus.
2. Review R-1 to R-4 and the platform's token issuance and revocation.
3. The chosen inbound forwarder, once it exists: authenticity of the DMARC verdict and the secret.
4. The pilot site's CSP, third-party scripts and `localStorage` exposure (L-5).
5. SES account configuration and domain authentication.
6. Dependency and container-image scanning (not performed here).
