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

Line by line: [DIRECTIVE_CHECKLIST.md](DIRECTIVE_CHECKLIST.md).

| Phase | Done inside our own platform | Waiting on something outside |
|---|---|---|
| A. Platform completion | Gateway, 12 provider connectors, permissions, security passes | Provider keys, real runs, price checks, written permission |
| B. Commercial foundation | Wallet, ledger, API keys with permissions and limits, receipts, finance reports, Razorpay, PayPal packs, client libraries | Real test and live payments; accountant on dollar invoices |
| C. Intelligent engine | Auto, best quality, lowest cost, budgets, reasons, comparison | Benchmarks, measured speed and reliability (needs real traffic) |
| D. Social studio | Library, drafts, calendar, publishing and figures for seven platforms, AI writing | Platform apps and reviews; a writing model |
| E. Workflows and business | Brands, visual workflows with conditions and schedules, video clipping, teams, developer API | Single sign-on and seat billing not built |
| F. Production and launch | Compose, deploy and rollback guide, backup and check scripts | Rebuild images, server, bucket, DNS, monitoring, load test with real work, private beta |

## Next, in order

1. **Owner: apply to Meta, Google (YouTube), TikTok, LinkedIn, X and Pinterest.** Longest wait.
2. Owner: one writing provider key and fal keys; send the permission requests.
3. Owner: Razorpay test keys; then a test purchase and renewal. PayPal sandbox keys.
4. Owner: review the shared sign-in change, decide when to merge and release.
5. Staging deploy with the real sign-in and bucket (needs go-ahead).
6. First real runs, fixing what they show; then open one platform and one provider.

Still ours if wanted: detecting highlights in long videos, burning captions into video, two accounts
of one platform on one post, single sign-on, referrals, blog, other languages, marketing pages for
the newer features.
