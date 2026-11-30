# Baalvion AI — keys and how to connect them

**Never send a key in chat, email or a ticket, and never commit one.** Put it directly in the place
below. Only the last four characters of a provider key are ever shown again.

## Payments (Razorpay)

| Setting | Where to get it |
|---|---|
| `RAZORPAY_KEY_ID` | Razorpay dashboard → Account & Settings → API keys |
| `RAZORPAY_KEY_SECRET` | Shown once when the key is generated |
| `RAZORPAY_WEBHOOK_SECRET` | A long random text you choose; type the same into the Razorpay webhook |
| `SELLER_GSTIN` | Optional. With it, receipts become tax invoices |

On this laptop they go in `Backend/services/ecosystem/ai-service/.env`; on the server in `ai.env`
(from `deploy/ai.env.example`, file mode 600). Restart the service and worker afterwards.

Then, in Baalvion AI:

1. **Admin → Payments & refunds → Payment setup** says whether Razorpay accepts the keys.
2. **Admin → Plans & pricing → Create in Razorpay** for each paid plan. No plan ids to copy.
3. In the Razorpay dashboard add a webhook with the address and events shown on the setup panel,
   keep automatic capture on, and have Subscriptions enabled.

Webhooks need a public HTTPS address, so they only arrive on a server. On a laptop the checkout
result and the worker's catch-up check still add credits.

**Use test keys (`rzp_test_`) only on a laptop or a private staging site.** Test payments cost
nothing but add real credits, which would then spend real money at the AI provider.

**Do not take live payments until at least one AI provider is open to customers** (below), or people
pay for credits they cannot use. Nothing in the code stops this.

## AI providers

Three have adapters. Only fal.ai is needed to launch; it is also the only one with video, audio
and 3D.

| Provider | Models listed | Keys |
|---|---|---|
| fal.ai | 16 (7 image, 4 video, 3 audio, 2 3D) | `FAL_KEY`; `FAL_BILLING_KEY` optional (balance and real cost) |
| Replicate | 3 image | `REPLICATE_API_TOKEN` |
| Runware | 5 image | `RUNWARE_API_KEY` |

Paste a key in **Admin → Providers → Set**. It is stored encrypted, used at once with no restart,
and checked immediately with a free lookup. (The environment file also works, with a restart.)

A key connects us to the provider. It does not by itself offer anything to customers. Each provider
card lists what is left:

1. Switch on internal testing.
2. Run one real test per model (**Admin → Models → Test**). The provider charges for it.
3. Record the provider's written permission to serve customers
   ([PROVIDER_INTEGRATION_STATUS.md](PROVIDER_INTEGRATION_STATUS.md) has the wording to send).
4. Each model must also be switched on, priced and licence-reviewed.

## Server and storage

| Setting | Note |
|---|---|
| `SECRETS_KEY` | Generate once; losing it makes stored provider keys unreadable |
| `DB_PASSWORD` | The limited account from `db/roles.sql` |
| `JWT_PUBLIC_KEY` | The sign-in service's public key |
| `S3_BUCKET`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Cloudflare R2 or any S3 store |

No Cloudflare or Hostinger key goes into the application.

## Cloudflare

- DNS records for `ai.baalvion.com` and `api.ai.baalvion.com` pointing at the server.
- Let `/v1/webhooks/*` through any bot or firewall challenge, or payment notifications are blocked.
- Cloudflare limits the size of a request through its proxy (100 MB on Free and Pro plans), while
  the app accepts video up to 200 MB. Check the plan; either lower `MAX_VIDEO_UPLOAD_BYTES` and the
  web app's limit, or use a higher plan.
- After deploying, check `seenClientIp` in admin health is the visitor's address.
