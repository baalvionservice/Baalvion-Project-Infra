# Baalvion AI — launch checklist

Where each key goes and what it switches on: [KEYS.md](KEYS.md).

One item at a time. Each item says what is needed, who does it, how, and how we prove it works.
Status: **DONE** · **IN PROGRESS** · **WAITING ON OWNER** · **PENDING** (not started).

Secrets (keys, passwords) never go in chat. They go in
`Backend/services/ecosystem/ai-service/.env` on this machine (git-ignored) and, at launch, in the
server's environment file.

| # | Item | Status |
|---|---|---|
| 1 | fal.ai account, credits and keys | WAITING ON OWNER |
| 2 | Razorpay test keys | PENDING |
| 3 | Razorpay webhook secret | PENDING |
| 4 | Connect plans (Admin → Plans → Create in Razorpay) | PENDING |
| 5 | File storage (Cloudflare R2) | PENDING |
| 6 | GSTIN and GST-inclusive or exclusive prices | Prices include GST (invoices split it out). GSTIN supplied; to take effect it must be set on the server as `SELLER_GSTIN` |
| 7 | Support email address | PENDING |
| 8 | Collecting legal entity | PENDING |
| 9 | Lawyer review of Privacy and Terms, refund policy | PENDING |
| 10 | Monthly credits per plan | Revised in migration 027 (free 10, Creator 330, Pro 990, Business 3,300); live only after that migration is deployed |
| 11 | Credit pack prices | Prices unchanged; pack credits revised in migration 027 (195, 660, 1,790) |
| 12 | Kling video model: launch or not | PENDING |
| 13 | PayPal account and keys, dollar pack prices, accountant's view on dollar invoices | WAITING ON OWNER |
| 14 | Google OAuth client and keys ([KEYS.md](KEYS.md)); review of the sign-in code change | WAITING ON OWNER |
| 15 | Staff list and roles | PENDING |
| 16 | Go-ahead to push and deploy | PENDING |
| 17 | DNS for ai.baalvion.com and api.ai.baalvion.com | PENDING |
| 18 | Written permission from fal.ai to serve our customers (web app, developer API) | PENDING, blocks launch |
| 19 | Replicate account and token, then its written permission | PENDING |
| 20 | Runware account and key, then its written permission | PENDING |
| 20a | OpenAI, Google AI, Runway, Stability AI, Black Forest Labs, ElevenLabs: account, key, one test run per model, terms read and written permission | PENDING |
| 21 | Open items in [SECURITY_REVIEW.md](SECURITY_REVIEW.md) marked "before launch" | PENDING, blocks launch |
| 22 | Publishing access from Meta, Google/YouTube, TikTok, LinkedIn, X, Pinterest (each reviews separately; start early) | WAITING ON OWNER |
| 23 | Malware scanner (clamd) running | PENDING |
| 24 | Limited database account on the server (`db/roles.sql`) | PENDING |
| 25 | Private bucket tested end to end | PENDING |
| 26 | Backups with a tested restore, and monitoring ([PRODUCTION_DEPLOYMENT.md](PRODUCTION_DEPLOYMENT.md)) | PENDING |
| 27 | Merge the verification fixes; rebuild and deploy every site that uses the shared sign-in code (`@baalvion/auth-sdk`) | PENDING |
| 28 | Sign in with the owner's own account on staging and check the admin console | PENDING |
| 29 | Rebuild both images (the service image now includes ffmpeg) and run migrations 018 to 026 | PENDING |
| 30 | Schedule `scripts/backup.sh` and `scripts/check.js` on the server | PENDING |
| 31 | One writing provider key, so captions and translation work | WAITING ON OWNER |

Items 18 to 20 were added with the provider gateway. **Do item 18 together with item 1**: without a
provider's written permission its models can be tested by staff but not offered to customers. At
least one provider needs item 18-style permission before launch. Wording to send, and what each
provider's terms say, is in [PROVIDER_INTEGRATION_STATUS.md](PROVIDER_INTEGRATION_STATUS.md).

---

## 1. fal.ai account, credits and keys — WAITING ON OWNER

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
6. In Baalvion AI -> Admin -> Providers -> fal.ai, switch on **Internal testing**.
7. Tell me "fal keys added" in chat. Do not paste the keys.

### What I do after that
Commands (run in `Backend/services/ecosystem/ai-service`):
`node scripts/provider-check.js` (connection and balance, free),
`node scripts/provider-check.js --prices` (free),
`node scripts/provider-check.js --generate flux-schnell` (one paid image; the worker must be running).

1. Free check: every model's price from fal's own pricing API is compared with the prices in our
   model registry; any difference is reported before anyone is charged a wrong amount.
2. Free check: the fal balance appears in Baalvion AI admin → System health.
3. Paid check, about USD 0.003: one real FLUX schnell image through the full pipeline (studio →
   queue → fal → our storage → credits charged → receipt of cost from fal's billing API).
4. Then, only with your OK, one real run per enabled model (Admin -> Models -> Test). A model that
   has not had a successful real run is never offered to customers. Approximate total: under USD 2.

### Done when
- [ ] Keys in `.env`, service restarted
- [ ] Price check: registry matches fal for every enabled model
- [ ] Balance visible in admin health
- [ ] One real image generated, stored privately, charged correctly, real cost recorded
- [ ] Every enabled model run once (with owner OK)

### Built for fal (from fal's documentation, read 2026-11-29) — DONE against stand-ins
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
- fal's terms were read afterwards and do not clearly permit this gateway: see item 18.
- fal's statement on training with customer data was not found on the pages read; ask when you ask
  for permission.

## 18. Written permission to serve customers — PENDING, blocks launch

1. Send the wording in [PROVIDER_INTEGRATION_STATUS.md](PROVIDER_INTEGRATION_STATUS.md) to fal.ai
   from the account's email.
2. Have your lawyer read the reply together with the terms (item 9).
3. Admin -> Providers -> fal.ai: allow the web app, the developer API, or both, exactly as the reply
   says. Paste the reference as the written basis and any limits under Restrictions.
4. Admin -> Models: for each model you will offer, check its licence and set "Commercial use".

### Done when
- [ ] Reply received and checked
- [ ] Channel switches set with the note recorded
- [ ] A verified model shows as available to a normal test customer
