# Baalvion AI — security review

Reviewed 2026-11-29 on branch `fix/ai-service-phase-a-security`. Baalvion AI is not deployed, so
none of these could have been used against real customers.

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

## Open

Before launch:

1. **No content moderation or malware scanning.** Prompts and uploads rely on each provider's own
   safety filter. Removing an output hides it but leaves the file in storage, which is not enough
   for unlawful material.
2. **Uploaded photos keep their metadata** (including GPS location) and are sent to providers.
3. **Database role.** The platform's `baalvion_app` role is a superuser. ai-service should have its
   own role limited to the `ai` schema. With `DB_SSL` on, the server certificate is not verified.
4. **IP rate limit behind the proxy chain.** It is per process and in memory, and web traffic may
   all arrive from one address. Verify on the real topology, or it will throttle real users.
5. **Legal review** of the erasure fingerprint, along with the rest of the privacy text.
6. **Dependency audit** and an independent penetration test.

Accepted or later:

- A worker that dies after a provider accepts a job but before that is saved will send it again
  when the lease ends. The customer is charged once; we may be billed twice.
- Finance staff can grant credits to their own account (it is audited).
- Staff with moderation or support roles can see prompts and outputs; viewing is not audited.
- The upload allowance check is not atomic; the rate limit bounds the overshoot.
- Razorpay subscription webhooks arriving out of order can move a status backwards.
- A credit pack's size is read when payment is captured, not when checkout started.
- The `signup_open` setting is accepted by the admin API but nothing reads it.
- Provider outputs (up to 500 MB) are held in worker memory while being stored.
- Cancelling a job the provider has already queued can leave a stored file nobody references.
