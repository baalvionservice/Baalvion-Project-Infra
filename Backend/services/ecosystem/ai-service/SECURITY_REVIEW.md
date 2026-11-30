# Baalvion AI — security review

First review 2026-11-29; second pass 2026-11-30 on branch `feat/ai-platform-internal`, covering the
upload, team, brand, social, workflow and staff features added since. Baalvion AI is not deployed,
so none of these could have been used against real customers.

**Scope.** All of `ai-service`, read by hand. For the web app: security headers and the screens
touched here. For the platform: only that the auth-gateway enforces CSRF.
**Not covered.** auth-service, auth-gateway internals, `@baalvion/payment-consistency`, the
server and network, dependency audit, penetration test, load test. This is not an independent
audit.

## Fixed (regression tests in `__tests__/security.test.js`)

| Severity | Finding | Fix |
|---|---|---|
| High | Cancelling while the worker was sending a job refunded it, then the worker wrote over the cancellation: the user got the result free and we paid the provider. | A job the worker is holding cannot be cancelled; a finished job can never be written over; if one finishes during submit the provider is told to cancel. |
| High | "Delete my data" then signing in again gave the free monthly credits, and any used promo code, again, without limit. | A keyed one-way fingerprint is kept until the grant lapses. Disclosed on the erase screen and privacy page: **counsel to confirm**. |
| Medium | Developer webhook URLs written as IPv4-mapped IPv6 (`[::ffff:127.0.0.1]`) passed the private-address check; so did parts of other reserved ranges. DNS could also change between check and delivery. | Reserved ranges come from one block list, and the connection itself resolves through the same check. |
| Medium | The worker's job lease (90s) was shorter than the largest provider timeout (180s), so a slow submit could be sent, and billed, twice. | Lease is 210s. |
| Medium | Nothing limited how much one account could upload. | 30 uploads a minute and 2 GB in any 30 days (configurable). |
| Medium | Paid staff test runs needed no permission; a model whose licence was unreviewed or restricted could be served once its provider was allowed. | Separate "internal testing" permission, off by default. Only `permitted` licences reach customers. Every permission change is kept with its basis and restrictions in an append-only table. |
| Medium | An abandoned subscription checkout blocked data erasure for good, with no way to cancel it. | It is expired (and cancelled at Razorpay) during erasure. |
| Low | The record of a payment amount mismatch was rolled back with the error. | Committed first, then reported. |
| Low | Two refunds sent at once could both go to Razorpay. | One refund at a time per payment. |
| Low | Promo codes could be tried 300 times a minute. | 5 a minute per account. |
| Low | Forged fal webhooks made us refetch fal's keys on every request. | At most one forced refetch a minute. |
| Low | AES-GCM accepted a shortened authentication tag. | Tag length fixed at 16 bytes. |
| Low | `Idempotency-Key` had no length limit. | 200 characters. |

## Closed on the second pass

| Area | What changed | Proof |
|---|---|---|
| Customer isolation | Every route under a workspace passes one membership gate before its handler, then the service checks the role again. | `isolation.test.js` enumerates the router: strangers 404, viewers refused, signed-out 401 |
| Team money | A member's generation spends the owner's credits only within a limit that starts at zero, checked under the owner's wallet lock. | `workspaces.test.js`, including simultaneous requests |
| Uploads | Streamed to disk, typed from their bytes, size limits per kind, serialised allowance check, camera metadata (including GPS) removed from images. | `files.test.js` |
| Malware | clamd scanning hook; `SCANNER_REQUIRED` refuses anything unscanned. **Off until we run clamd.** | `files.test.js` against a stand-in daemon |
| Content | Staff term list for prompts and captions, user reports, takedown that deletes the file and blocks the same bytes. | `files.test.js`, `admin.test.js` |
| Database account | `db/roles.sql` creates an account limited to rows in the `ai` schema. | Run locally: the app worked; other schemas, ledger edits and DDL were refused |
| Database TLS | The server certificate is verified unless `DB_SSL_INSECURE` is set. | `hardening.test.js` |
| Own-account credits | Staff cannot add credits to themselves. | `hardening.test.js` |
| Staff viewing content | Opening a customer's generation or the recent results is audited. | `hardening.test.js` |
| Billing integrity | A pack delivers what was quoted at checkout; an older subscription event cannot overwrite a newer one. | `hardening.test.js` |
| Sign-up switch | `signup_open` now closes new accounts. | `hardening.test.js` |
| Files after cancel | Results arriving for a cancelled job are queued for deletion. | `hardening.test.js` |

Performance changes: results are streamed to disk rather than held in memory; signed-in requests no
longer write a row each time; the monthly grant no longer locks the wallet on every page load;
workflow spend is indexed; operational records are purged on a schedule.

Read load on a laptop (20 concurrent, test data, `scripts/load-test.js`): p95 between 11 and 84 ms,
no errors; 316 to 3,362 requests a second depending on the route. **Not** a capacity figure: no
generation, upload or payment load, one process, tiny tables.

## Checked with real signed-in accounts (2026-11-30)

No customer or team could read, change, delete or borrow another's content by its id (see
[DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md)). Fixed from that pass: deleted files that stayed on
disk, and a session race that signed customers out. A signed file link opens for whoever holds it
until it expires; altered links are refused. Staff role removal can lag by up to 15 minutes.
Not a penetration test.

## Added with the directive features (2026-11-30)

- **Social tokens** are encrypted, never returned by any route, and deleted on disconnect, team
  deletion and account erasure. A sign-in state value is stored hashed and works once.
- **A post that may have gone out is never sent again** without the person asking.
- **Video tools** read customer files only as the container they were recognised as, with network
  protocols off, so a crafted file cannot make the server fetch an address.
- **API keys** now carry permissions and an optional monthly limit, checked inside the same
  transaction that reserves credits.
- **Signed files** may be read by script from our own site only (needed by the 3D viewer). The
  web policy now allows WebAssembly (`wasm-unsafe-eval`), not JavaScript eval.
- **Shared sign-in change, needs review:** linking a Google sign-in to an account whose email was
  never verified now voids its password and sessions. Before this, someone could register another
  person's address and keep access after that person arrived through Google. This applies to every
  site using auth-service social sign-in once deployed.

## Open

Before launch:

1. **The content classifier is off.** It uses OpenAI's moderation check and needs that key.
2. **Malware scanning is not running.** Needs a clamd service and `SCANNER=clamav`.
3. **Video and audio keep their metadata**; only images are cleaned.
4. **IP rate limit.** Set `TRUST_PROXY_HOPS` for the real proxy chain and confirm `seenClientIp` in
   Admin health is the visitor's address. The counter is per process and in memory.
5. **Use the limited database account** from `db/roles.sql` (the platform default is a superuser).
6. **Legal review** of: the erasure fingerprint; what stays with a team when a member erases their
   data (files and posts they added remain, unlinked); privacy and terms generally.
7. **Dependency audit** and an independent penetration test.

Accepted or later:

- Invitation links are not tied to an email address: whoever opens one first joins. They are
  single use, expire in seven days and can be withdrawn.
- A worker that dies after a provider accepts a job but before that is saved will send it again.
  The customer is charged once; we may be billed twice.
- A workflow step that dies between creating a post or file and recording it can create it twice.
- Staff with support or moderation roles can see prompts and outputs (now audited).
- The web app's content security policy still allows inline scripts.
