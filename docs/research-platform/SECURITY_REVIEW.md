# Research platform: security and performance review (Phase 11)

Scope: the research routes of `brand-connector-service` (account, public, extension, staff, billing webhook) and the `research.baalvion.com` site. Reviewed locally on the code as of this commit, against a throwaway Postgres. **Not** a penetration test, and nothing here was run against production. The auth service, the gateway and the shared packages are out of scope except where noted.

## What was tested, and how

| Area | Method | Result |
|---|---|---|
| Authentication on every route | `e2e/research-security.js` reads the router stacks and calls all **118 account, 5 extension and 48 staff** routes with no token and with a garbage token | every one is 401, never 5xx |
| Staff routes vs ordinary members | same script, member token on all 48 staff routes | every one is 403 |
| Cross-user access (IDOR) | `e2e/research-idor.js`: one user owns one of everything (saved keyword, tracked channel, connection, extension device, share link, risk report, rights, policy log, workspace, content item, deal, invoice, payment, kit enquiry, rank track, project, saved report); a second user calls **every id-taking route (50+ calls)** plus ids smuggled in request bodies | every call refused (404/403/400); the owner's data unchanged afterwards; lists, dashboard and export of the other user contain none of it; control: the same GET urls return 200 for the owner |
| Malformed input | invalid JSON, 1.2 MB body, SQL-looking and traversal ids on six id routes, odd body shapes (array, null, operator objects) | clean 400/404/413, never 5xx, no stack or SQL in error bodies |
| Share links | unknown, 300-char, null-byte, SQL-looking and traversal tokens | all the same 404 |
| Payment webhook | no signature and a wrong signature | refused (4xx) |
| CORS | preflight and normal request from a foreign origin | origin never echoed, no wildcard |
| Rate limits | code redemption hammered from one address | throttled after 8 |
| Headers (service) | helmet; `x-powered-by` absent | present |
| Headers (site) | `next.config.ts`, and live `curl` on the dev server | X-Frame-Options DENY, nosniff, HSTS, Referrer-Policy, Permissions-Policy, CSP present |
| SQL injection | every `sequelize.query` in research code read by hand | all values pass through `replacements`; no string-built SQL |
| SSRF | every outbound call read by hand | only fixed bases (YouTube API, Google OAuth, Razorpay, CMS vault); user-supplied URLs (licence link, published link, kit links) are stored and shown, never fetched by the server |
| Open redirect | OAuth callback and login `next` | callback redirects only to the configured site url; `next` finding below |
| Secrets in logs | all `console.*` in research code | only `err.message` is logged; the YouTube key is in the URL but fetch failures are re-thrown as a fixed message |
| Tokens at rest | code read | Google refresh tokens AES-256-GCM sealed; share, extension and pairing tokens stored as SHA-256 only; extension code redemption is a single atomic `UPDATE ... RETURNING` |
| Browser token storage | code read | access token is in memory only; no tokens in localStorage; refresh cookie is the auth service's (HttpOnly, Secure in production, SameSite=Lax) |
| CSV injection | `Reports` export | cells beginning `= + - @` tab or CR are prefixed with `'` |
| Dependencies | `pnpm audit --prod` over the whole workspace, filtered to paths through the two packages | see findings 7 to 9 |

Run them again after any change to routes, auth or sharing:

```
node e2e/research-idor.js        # TRUST_PROXY_HOPS=2, fresh DB with every migration
node e2e/research-security.js
```

## Findings

Severity is my judgement for this product. "Fixed" means changed and covered by a test.

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | **Medium** | **Open redirect after login.** `safeNext` (the `?next=` guard) accepted `/\t/evil.example`. Browsers strip the tab, so the target becomes `//evil.example`, a protocol-relative address on another site. | **Fixed.** Control characters now rejected (`src/lib/safe-next.ts`); three new cases in `src/lib/safe-next.test.mjs`. |
| 2 | Medium (policy) | **"Delete everything" keeps some rows keyed to the user id**: subscription and payment records, the Pro-access grants ledger, referral codes and referrals, coupon redemptions, trial claims (which hold a hashed IP). The workspace doc already says the trial/referral/coupon rows are kept on purpose, to stop repeat free access. Payments are normally kept for tax. | **Open, needs a decision.** The privacy policy must say what is kept and for how long. Suggested: keep payment rows for the legal minimum, drop `referral_codes`, and blank `ip_hash` after 90 days. I did not change this: it is an owner and legal decision and it touches the growth and billing code. |
| 3 | Low | **OAuth `state` is a signed, 10-minute token but is not tied to the browser that started it.** An attacker could start a connect flow and trick a victim into finishing it, linking the attacker's channel to the victim's account (login CSRF style). The same key (`RESEARCH_TOKEN_KEY`) is also used to encrypt tokens and to sign state. | Open. Fix: set a short-lived HttpOnly cookie when the flow starts and compare it in the callback; derive separate keys with HKDF. Needs a real Google round trip to test, so not changed blind. |
| 4 | Low | **CSP allows `'unsafe-inline'` scripts** in production (Next injects inline bootstrap scripts). Dev also has `'unsafe-eval'` (dev only). | Open. Moving to nonces needs middleware and a production build test. Mitigated by React escaping, no `dangerouslySetInnerHTML` except JSON-LD (which escapes `<`), and `object-src 'none'`. |
| 5 | Low | **`/shared/<token>` page** puts the token in the URL path; the page sets `no-referrer` in its metadata but the HTTP header is the site default (`strict-origin-when-cross-origin`). Same-origin requests would carry it; cross-origin only send the origin. | Open, cosmetic. Add a route-specific `Referrer-Policy: no-referrer` header in `next.config.ts` when convenient. |
| 6 | Low | Workspace invite link carries the code as a query string (`/workspace?join=<code>`). Single use, 7 days, 18 random bytes, so low risk, but it can appear in browser history. | Accepted. |
| 7 | Medium | **Dependency: `body-parser` 2.3.0 (via `express@5.2.1`) DoS on trailing bytes after a compressed body.** Patched in 2.4.0. | **Fixed 2026-12-02:** express 5.3.0 with body-parser 2.4.0; all 24 research e2e suites and 132 unit tests re-run and pass. |
| 8 | Medium | **Dependency: `zod` 3.25.76** memory exhaustion validating very large constrained collections (fix is in zod 4). | Open. Bounded in practice by the 1 MB body limit and `.max()` on every array. A zod 4 migration is a separate change. |
| 9 | Low to Medium | Other advisories on our two packages: `moment` via `sequelize` (locale path traversal; we never pass user input as a locale), `source-map-js` via `next`/`postcss` (build time), and the **shared `@baalvion/telemetry` package** pulls old OpenTelemetry, `cross-spawn`, `@grpc/grpc-js`, `brace-expansion`, `minimatch`, `glob`. | Open, report only. 23 advisories on paths through these two packages (1 critical in `cross-spawn` 7.0.x which is only exploitable when spawning batch files on Windows, 5 high). `Backend/packages/**` changes ripple platform-wide, so the owner of `@baalvion/telemetry` should upgrade it; I did not touch it. 124 advisories in the whole workspace. |
| 10 | Info | The language cookie set by the i18n code (`document.cookie`, SameSite=Lax) has no `Secure` flag. It holds a language code only. | Accepted. |
| 11 | Info | `TRUST_PROXY_HOPS` must match the real number of proxies in front of the service. Too low: all visitors share one rate limit; too high: visitors can pick their own address. | Documented in the runbook. |
| 12 | Info | New pages `/tracking /gap /compare /seo-check /reports` were missing from `robots.ts` (they already had `noindex`). | **Fixed** (`src/app/robots.ts`). |

Not found: any route reachable without auth that should not be, any cross-user read or write, any string-built SQL, any server-side fetch of a user-supplied address, any secret in a log line, any token in browser storage.

## Data export and erase: table by table

"Download my data" and "Delete everything" were checked against every `media_research_*` table that carries a user id (35 of 49 tables). Hooked into both: saved keywords and checks, tracked channels, connections and daily numbers, AI usage, risk reports, rights, policy log, workspaces, members, content, comments (anonymised in others' workspaces), invites, business profile, deals, invoices, payments, media kit and enquiries, extension devices and pairing codes, profile, share links, feedback, **rank tracking, projects, saved reports** (new in this round).

Deliberately kept after erase (finding 2): subscriptions, subscription payments, grants, referral codes, referrals, coupon redemptions, trial claims, and suspension records (`blocks`, created by staff). Exported but not erasable by the user: payments and free-access grants.

Re-checked after the other work in this round (rank, projects, reports, audit, top videos): their tables have `user_id` and are in both the export and the erase path; the new routes are covered by the IDOR and probe tests above.

## Performance

Setup: throwaway Postgres in Docker on a developer laptop, database seeded with **1,020 users, 20,050 saved keywords, 804,500 keyword checks, 1,000 channels with 40,000 snapshots (each with 15 videos of JSON), 182,865 days of channel analytics**, plus one heavy user (50 keywords with 90 checks each, 10 tracked channels). Tool: `scripts/research-load-signed-in.cjs` (new; signed-in read mix; 61 users rotated).

| Run | Result |
|---|---|
| 2,400 requests, 40 concurrent, 12 endpoints | **476 requests a second**, 0 errors, 0 server-side errors logged |
| p50 / p95 (ms) | dashboard 119 / 136; tracking 49 / 61; gap 49 / 61; saved 73 / 86; tracked 96 / 113; plan 152 / 175; top-videos 51 / 63; audit 52 / 64; rank 63 / 74; projects 73 / 88; reports 61 / 74 |
| Slowest single request | 314 ms (plan) |
| `EXPLAIN ANALYZE` on the heavy user | keyword history 2.1 ms (4,500 rows), competitor snapshots 0.4 ms, tracked list 0.2 ms, channel days 0.5 ms; every one uses an existing index |

Conclusion: **no migration 029 was added**; no index is justified by these numbers. `/plan` is the slowest read because every page load calls it and it runs several small queries; if it ever shows up in production, cache the plan per user for a few seconds.

**These are local numbers.** One laptop runs the database, the service and the load tool together; the connection pool, network and real data shapes differ in production. Use them to compare before and after a change, not to promise capacity. The YouTube quota, not the database, is the real ceiling on how many fresh searches and channels we can serve.

The old `scripts/research-load-check.cjs` only exercises the public search, which is limited to 30 requests a minute per address, so it mostly measures the limiter.

## Still to do before launch (not done here)

1. Decide and write finding 2 into the privacy policy.
2. Findings 3, 7 and 8 (state binding, express and zod upgrades) with a test run each.
3. Penetration test or at least an independent review of the auth service and gateway; this review did not cover them.
4. Re-run both security scripts and the load script on the staging copy with the production configuration (`TRUST_PROXY_HOPS`, CORS origins, `RESEARCH_AUTO`).
