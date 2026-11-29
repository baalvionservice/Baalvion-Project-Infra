# Baalvion AI — product roadmap

From the owner's "Master Development Directive" (2026-11-29). State as of that date, checked
against the code. Day-to-day detail is in [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md).

**Positioning:** One Platform. Every AI. Create, Automate and Publish. An AI operating platform
for creators, developers, agencies and businesses, not another model marketplace.

## Rules that apply to every phase

- Continue from what exists. Do not rebuild or remove working features.
- No fabricated pricing, authorisation, payments, analytics or quality/savings claims.
- No paid provider call, push or deploy without the owner's approval.
- Customer-serving permissions are off until written authorisation is recorded.
- A provider is "integrated" only after real calls with real credentials.
- Official social APIs and OAuth only. Never ask for social passwords.
- Never call something production ready on mocked tests alone.
- Go live only when the platform is complete to production standard.

## Phases

| Phase | Built | Missing |
|---|---|---|
| **A. Complete the platform** | Gateway for fal, Replicate, Runware; model registry; per-channel and testing permissions; security review and fixes | Real provider calls and price verification (needs keys); written provider permission; developer API upload endpoint; OpenAI, Google, Runway, Stability, Black Forest Labs, ElevenLabs not evaluated |
| **B. Commercial foundation** | Wallet with reservations, append-only ledger, refunds; Razorpay packs and subscriptions (coded, never run); receipts; API keys, rate limits, usage log, webhooks; cost and contribution report | Razorpay sandbox run; international payments; per-key spend limits and permissions; customer-set spending limits; SDKs; per-customer margin report |
| **C. Intelligent engine** | Routing among providers of the *same* model (priority, lowest cost, fastest, balanced) with failover; compare view | Choosing *between* models from what the customer wants: Auto, Best quality and Lowest cost modes; budget input; capability matching; benchmarks to justify quality claims; explanations at that level |
| **D. Social Studio** | Image and audio uploads, projects, favourites | Everything social: content library with folders and video upload, account connections, AI captions and variants, publishing, scheduling, calendar, analytics. Each platform needs its own app review: apply early |
| **E. Workflows and business** | Prompt templates; organisation tables only | Brand workspace; predefined then visual workflows; teams, roles, budgets, shared projects, business audit and reporting |
| **F. Production and launch** | Dockerfile, health checks, automated tests | Deployment, object storage, domain/SSL, monitoring, backups and recovery, rollback runbook, load test, private beta |

Studio also still lacks prompt assistance, batch generation beyond multiple images, video upload,
and music generation (no licensed provider chosen).

## Documents still to write

- `PRODUCTION_DEPLOYMENT.md` (phase F; topology notes are in the README for now).
- `COMPETITIVE_ANALYSIS.md` (needs current research on OpenRouter, fal.ai, Replicate, Runware,
  Eden AI, Segmind, Novita AI, social media management and AI content tools). Do it before
  designing phase C, so the engine is built around a real gap.

## Next

1. Owner: fal keys and top-up, then the real verification run (launch checklist item 1).
2. Owner: send the permission request to fal (item 18).
3. Developer API upload endpoint.
4. Competitive analysis, then the phase C engine.
