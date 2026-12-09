# Voice agents: codebase audit and implementation report

Date: 2026-12-04. Branch: `feat/ai-sales-voice-foundation`.
Product address: `sales.baalvion.com` (approved by the owner; replaces `voice.baalvion.com` from the directive).

This is Step 1 of the voice agent directive. It was read from source in this repository. Nothing here
was checked against the production server unless it says so.

## Summary

- Voice calling extends the sales platform already built here. Leads, consent, do-not-contact lists,
  calling hours, retries and the call queue exist and must not be rebuilt.
- **There is no telephony code in the repository.** Nothing mentions Exotel. No service places or
  receives a phone call, streams call audio, records or summarises a call.
- ElevenLabs is integrated only for generating speech, sound, music and transcripts from files. It is
  not a phone agent, and that service's own status file records no real run against it.
- Two wallets could serve voice billing. Neither fits without a decision (see below).
- The ₹0.10 per minute goal cannot be assumed reachable. Selling prices must come from entered,
  verified provider rates.

## Architecture

pnpm and Turborepo monorepo. Backend services by domain under `Backend/services/`, shared libraries in
`Backend/packages/`, Next.js apps in `Frontend/`, service catalog and enforced contract in
`Backend/catalog/`. Node services use Express; a finance suite is written in Java (Spring).

| Area | Where |
| --- | --- |
| Sales platform backend | `Backend/services/ecosystem/ai-sales-service` (port 3120, schema `ai_sales`) |
| Sales platform web app | `Frontend/sales.baalvion.com` (port 3121) |
| AI gateway (image, video, audio, text) | `Backend/services/ecosystem/ai-service`, `Frontend/ai.baalvion.com` |
| Sign-in | `Backend/services/identity/auth-service`, `auth-gateway` |
| Admin console | `Frontend/admin.baalvion.com`, `Backend/services/platform/admin-service` |
| Email, SMS, push | `Backend/services/infrastructure/notification-service` |
| Money | `Backend/services/commerce/financial-services-java`, `@baalvion/payment-consistency`, `@baalvion/money`, `@baalvion/ledger` |

## Database and migrations

Each domain owns a PostgreSQL schema. The sales service uses plain SQL files applied in order by its
own `migrate.js`, one transaction each, with row-level security on every customer table. The AI service
uses the same pattern in schema `ai`. Voice work adds migrations to `ai_sales` only; nothing existing
is dropped or rewritten.

Production caveat: row-level security is ignored for superuser database roles. The sales service must
connect as a `NOSUPERUSER NOBYPASSRLS` role.

## Sign-in and permissions

RS256 tokens from auth-service, verified with `@baalvion/auth-node`. Browsers go through the
auth-gateway, which holds the session in HttpOnly cookies and forwards `/api/ai-sales/*`. The sales
service decides access from its own membership table (`owner`, `manager`, `sales`); token roles only
identify platform staff (`super_admin`, `platform_admin`). The AI service instead reads staff roles from
the central business grant (`biz:ai`). The sales service should adopt a `biz:sales` grant before staff
other than the owner administer it.

## AI gateway

`ai-service` has a provider registry, adapters (`providers/`), encrypted provider credentials,
per-provider health with a circuit breaker (`service/providers.js`), routing (`service/routing.js`) and
a leased background worker. Its error type separates "the provider certainly did not take the work"
from "unknown", which voice calls need too.

It is built around jobs that finish with a file. A live phone conversation is not such a job, so the
voice adapters belong in the sales domain and copy these rules rather than call that job pipeline.

## Wallet and credits

| Candidate | What it does | Gap for voice |
| --- | --- | --- |
| `ai-service/service/wallet.js` | Hold, capture, release; idempotent grants; ledger | Keyed by **one user**; whole-number credits; lives inside the AI product |
| Java `wallet-service` | Wallets by holder; holds with capture and release; idempotency header; internal-role only | Whether it runs in production was **not checked**; no Node client for sales |

**Recommendation:** check on the server whether the Java wallet service is running and usable. If it is,
bill voice to a business holder there. If not, the choice is to add an organisation owner to the AI
wallet, which changes that service's contract and needs its owner's review. Do not write a third wallet.
This must be settled before call billing (Step 7).

## Billing and payments

Razorpay and PayPal live in `ai-service/billing/`. Razorpay webhooks are de-duplicated by provider and
event id in `webhook_events`. Keys can come from the central vault in the admin console
(`billing/vault.js`). Captured payments are reported to the group payment spine
(`@baalvion/payment-consistency`), which feeds the admin console. The spine has no refund state.

## Admin console

`admin.baalvion.com` has sections per product, including one for Baalvion AI that calls the service
through a typed client. Voice administration starts as operator screens inside `sales.baalvion.com`;
money and access summaries can be added to the central console later, as was done for Baalvion AI.

## Provider adapters that exist

fal, Replicate, Runware, OpenAI, Anthropic, Google, Deepgram, ElevenLabs, Runway, Stability, Black
Forest Labs, Meshy (all in `ai-service/providers/`). Twilio is used for SMS in notification-service.
No Exotel adapter. No telephony adapter of any kind.

## Logging, queues, workers, webhooks

- `@baalvion/telemetry` and `@baalvion/logger` for logs; `@baalvion/graceful-shutdown` for stopping.
- notification-service uses BullMQ queues on Redis.
- ai-service's worker claims database rows with `FOR UPDATE SKIP LOCKED` and leases.
- The sales call queue already uses the database lease pattern. Keep it.
- Provider callbacks: verify the signature over the raw body, record the event id once, and treat the
  callback as a prompt to fetch the true state rather than as the truth.

## Reuse, extend, build

| Need | Decision |
| --- | --- |
| Tenancy, leads, consent, suppression, calling hours, retries, queue, audit | Reuse (sales service) |
| Sign-in, gateway, CSRF | Reuse |
| Compliance approval, preference checks, complaints | Built on this branch |
| Cost and margin calculator | Built on this branch |
| Agent setup and templates | Build (sales service) |
| Call records, transcripts, summaries, recordings | Build; recordings need storage, consent and retention rules |
| Exotel and ElevenLabs agent adapters, webhooks | Build against official documentation |
| Wallet | Reuse one of the two above |
| Payments | Reuse AI service billing or the payment spine |

## Blocked until the owner provides

| Item | Blocks |
| --- | --- |
| Exotel account with voice streaming enabled, and its written rate | Any real call |
| Paid ElevenLabs key and confirmation that its terms allow resale | Voice agent, selling to customers |
| Telecom registration and approved caller numbers | Outbound calling |
| Test numbers whose owners agree to be called | Call, interruption and latency tests |
| Native Hindi and Marathi speakers | Any claim of language quality |
| Wallet decision | Call billing |

## Not verified

- Current telecom rules for each call category. The compliance screens record what an administrator
  checked; they do not decide what the law requires.
- Whether the Java wallet service is deployed.
- Provider prices. None are stored in the code.
