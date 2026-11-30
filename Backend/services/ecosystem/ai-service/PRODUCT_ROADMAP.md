# Baalvion AI — product roadmap

From the owner's "Master Development Directive" (2026-11-29) and the instruction of 2026-11-30 to
finish the platform itself before any external integration. Detail:
[DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md).

**Positioning in the directive:** One Platform. Every AI. Create, Automate and Publish.
**Research caution:** creation plus publishing already exists elsewhere
([competitive analysis](COMPETITIVE_ANALYSIS.md)); the edge still has to be chosen and proved.

## Rules for every phase

- Continue from what exists. Do not rebuild or remove working features.
- No fabricated pricing, authorisation, payments, analytics or quality or savings claims.
- No paid provider call, push or deploy without the owner's approval.
- Customer-serving permissions are off until written authorisation is recorded.
- A provider is "integrated" only after real calls with real credentials.
- Official social APIs and OAuth only. Never ask for social passwords.
- Never call something production ready on mocked tests alone.

## Where each phase stands

| Phase | Done inside our own platform | Waiting on something outside |
|---|---|---|
| A. Platform completion | Gateway, permissions, developer uploads, security passes | Provider keys, real runs, price verification, written permission; other providers not evaluated |
| B. Commercial foundation | Wallet, ledger, reconciliation, API keys, receipts, finance reports | Razorpay test and live; international payments. Still ours: per-key limits, SDKs |
| C. Intelligent engine | Auto, best quality, lowest cost, budgets, reasons, comparison | Benchmarks, live prices, measured speed and reliability (needs real traffic) |
| D. Social studio | Library, drafts, platform preparation, calendar, queues, manual publishing | Platform app reviews, account connection, publishing, analytics, AI captions |
| E. Workflows and business | Brands, visual workflows, teams, limits, dashboards | Still ours: branching, scheduled runs, seat billing, single sign-on |
| F. Production and launch | Images build, compose, deploy and rollback guide, database account, read load test | Server, bucket, DNS, monitoring, backups, load test with real work, private beta |

## Real-user verification (2026-11-30)

Done on one laptop with real sign-in: the ten internal development areas, access between customers
and teams, and signed-in layouts. Ten problems found and fixed. Results and limits:
[DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md). This is not a staging or production verification.

Small items it turned up, still ours to do: a customer Report button; keep the invitation through
sign-up; rename a project on screen; show an error when the account request fails.

## Next, in order

0. **Owner: decide when to merge and release the fixes.** The two-tab sign-out fix is in the shared
   sign-in code, so each site using it has to be rebuilt and deployed to get it.
1. **Owner: apply to Meta, Google (YouTube) and the others for publishing access.** Longest wait of
   anything on this list.
2. Owner: fal keys and top-up; send the permission request. Then the first real generation.
3. Owner: Razorpay test keys. Then an end-to-end test purchase.
4. Owner: decide the first customer and try the three closest competitors.
5. Staging deploy with the real sign-in and bucket (needs go-ahead).
6. Direct publishing for the first platform approved.
7. Developer API for workspaces, posts and workflows; per-key limits.
