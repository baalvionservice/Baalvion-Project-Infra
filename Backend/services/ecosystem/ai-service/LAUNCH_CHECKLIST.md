# Baalvion AI — launch checklist

One item at a time. Each item says what is needed, who does it, how, and how we prove it works.
Status: **DONE** · **IN PROGRESS** · **WAITING ON OWNER** · **PENDING** (not started).

Secrets (keys, passwords) never go in chat. They go in
`Backend/services/ecosystem/ai-service/.env` on this machine (git-ignored) and, at launch, in the
server's environment file.

| # | Item | Status |
|---|---|---|
| 1 | fal.ai account, credits and keys | IN PROGRESS |
| 2 | Razorpay test keys | PENDING |
| 3 | Razorpay webhook secret | PENDING |
| 4 | Razorpay plan IDs (Creator, Pro, Business) | PENDING |
| 5 | File storage (Cloudflare R2) | PENDING |
| 6 | GSTIN and GST-inclusive or exclusive prices | PENDING |
| 7 | Support email address | PENDING |
| 8 | Collecting legal entity | PENDING |
| 9 | Lawyer review of Privacy and Terms, refund policy | PENDING |
| 10 | Monthly credits per plan | PENDING |
| 11 | Credit pack prices | PENDING |
| 12 | Kling video model: launch or not | PENDING |
| 13 | International payments | PENDING |
| 14 | Google sign-in | PENDING |
| 15 | Staff list and roles | PENDING |
| 16 | Go-ahead to push and deploy | PENDING |
| 17 | DNS for ai.baalvion.com and api.ai.baalvion.com | PENDING |

---

## 1. fal.ai account, credits and keys — IN PROGRESS

fal.ai runs the AI models. It is **prepaid**: you buy credits, each generation draws them down,
and when the balance falls below fal's lock threshold **every generation fails** until you top up.
Purchased credits expire after 365 days. Server errors are never charged.

### Owner steps
1. Sign in at https://fal.ai (use a company email, not a personal one).
2. **Add credits**: https://fal.ai/dashboard/billing. Suggested first top-up: USD 50. It covers
   the test run (under USD 2) and the first launch weeks, and paid amounts raise the concurrency
   limit (new accounts can run only **2 generations at once**; self-serve maximum is 40).
3. Optional but recommended: turn on auto top-up in the billing page if it is offered for your
   account, so the balance never reaches the lock threshold.
4. **Create two keys** at https://fal.ai/dashboard/keys:
   - Name `baalvion-ai-generate`, preset **API**, no expiry (or 1 year with a reminder).
   - Name `baalvion-ai-billing`, preset **BILLING** (read-only: balance and real costs).
5. Put them in `Backend/services/ecosystem/ai-service/.env`:
   ```
   FAL_KEY=<the API key>
   FAL_BILLING_KEY=<the BILLING key>
   ```
6. Tell me "fal keys added" in chat. Do not paste the keys.

### What I do after that
Commands (run in `Backend/services/ecosystem/ai-service`): `node scripts/fal-check.js` for the free
checks, `node scripts/fal-check.js --generate` for the one paid image.

1. Free check: every model's price from fal's own pricing API is compared with the prices in our
   model registry; any difference is reported before anyone is charged a wrong amount.
2. Free check: the fal balance appears in Baalvion AI admin → System health.
3. Paid check, about USD 0.003: one real FLUX schnell image through the full pipeline (studio →
   queue → fal → our storage → credits charged → receipt of cost from fal's billing API).
4. Then, only with your OK, one real run per enabled model. Approximate total: under USD 2.

### Done when
- [ ] Keys in `.env`, service restarted
- [ ] Price check: registry matches fal for every enabled model
- [ ] Balance visible in admin health
- [ ] One real image generated, stored privately, charged correctly, real cost recorded
- [ ] Every enabled model run once (with owner OK)

### Built for fal (from fal's documentation, read 2026-11-29) — DONE, 77 tests passing
- **Locked account alert**: a 403 from fal (no balance, spending limit, or a key that may not use
  the model) is recorded as `PROVIDER_ACCOUNT_BLOCKED`, users get their credits back, and admin
  health shows the alert.
- **Real cost per generation** from fal's billing-events API (`FAL_BILLING_KEY`), stored next to
  our estimate so margins are measured, not assumed.
- **Fal's public copies expire after 6 hours** (`X-Fal-Object-Lifecycle-Preference`); our private
  copy is the only lasting one.
- **Safety-filter blocks** (`content_policy_violation`) tell the user plainly and refund them.
- **Our own failures are never reported as fal's**: an internal error gets `INTERNAL_ERROR`, a
  clear message and a refund.
- Admin health (Baalvion AI admin and admin.baalvion.com) shows the fal balance, a low-balance
  warning below `FAL_LOW_BALANCE_USD` (default 20) and any blocked generations in the last hour.

### Still open for item 1
- fal stores request inputs and outputs for 90 days by default. Turning that off
  (`X-Fal-Store-IO: 0`) risks losing a result if our worker is slow, so it stays on; asking fal
  for zero data retention is a sales conversation if you want it.
- fal's terms for resellers and its statement on training with customer data were not on the
  pages read; please glance at https://fal.ai/terms when you create the account.
