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

Twelve have connectors. Only fal.ai is needed to launch; add one writing provider for captions and
translation.

| Provider | Models listed | Setting | Priced |
|---|---|---|---|
| fal.ai | 16 (image, video, audio, 3D) | `FAL_KEY`; `FAL_BILLING_KEY` optional | 13 |
| Replicate | 3 image | `REPLICATE_API_TOKEN` | 3 |
| Runware | 5 image | `RUNWARE_API_KEY` | 5 |
| OpenAI | 6 (writing, image, editing, transcription) | `OPENAI_API_KEY` | 2 |
| Google AI | 7 (writing, image, editing, video, speech) | `GEMINI_API_KEY` | 4 |
| Runway | 4 (video, image) | `RUNWAY_API_KEY` | 4 |
| Stability AI | 8 (image, editing, upscale, audio, 3D) | `STABILITY_API_KEY` | 8 |
| Black Forest Labs | 3 image | `BFL_API_KEY` | 3 |
| ElevenLabs | 5 (speech, sound, music, transcription) | `ELEVENLABS_API_KEY` | 4 |
| Anthropic | 1 (writing) | `ANTHROPIC_API_KEY` | 1 |
| Meshy | 1 (3D) | `MESHY_API_KEY` | none |
| Deepgram | 2 (speech to text, text to speech) | `DEEPGRAM_API_KEY` | 1 |

Models from the nine added on 2026-11-30 start **switched off**. A model with no price is one whose
provider publishes no price per image, clip or second; after a test run, set a credit price in
**Admin → Models**.

Paste a key in **Admin → Providers → Set**. It is stored encrypted, used at once with no restart,
and checked immediately with a free lookup. (The environment file also works, with a restart.)

A key connects us to the provider. It does not by itself offer anything to customers. Each provider
card lists what is left:

1. Switch on internal testing.
2. Run one real test per model (**Admin → Models → Test**). The provider charges for it.
3. Record the provider's written permission to serve customers
   ([PROVIDER_INTEGRATION_STATUS.md](PROVIDER_INTEGRATION_STATUS.md) has the wording to send).
4. Each model must also be switched on, priced and licence-reviewed.

Before customers use a new provider, check the privacy policy covers sending their content to it.

## International payments (PayPal)

`PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`, and `PAYPAL_MODE` (`sandbox` until
you are ready, then `live`). In PayPal add a webhook to `https://api.ai.baalvion.com/v1/webhooks/paypal`
for *Checkout order approved*, *Payment capture completed*, *refunded* and *reversed*. Then set a
dollar price per pack in **Admin → Plans & pricing** (in cents; empty means not sold abroad). Ask
your accountant how dollar sales are invoiced before going live.

## Social platforms

For each of Instagram, Facebook, YouTube, TikTok, LinkedIn, X and Pinterest: create an app with the
platform, then paste its client id and secret in **Admin → Social platforms** (or
`INSTAGRAM_CLIENT_ID` and so on). Register the redirect address shown there:
`https://ai.baalvion.com/dashboard/social/callback`.

1. Switch on *Staff may connect for testing*, connect your own account, publish a test post.
2. Apply for the platform's app review.
3. Record the approval reference and **Open to customers**.

Posting through X is a paid product. Instagram, Facebook and Pinterest fetch files from us, so file
storage must have public HTTPS links (S3 or R2). TikTok's calls were not read from TikTok's own
pages; expect corrections on the first run.

## Google sign-in

In Google Cloud create an OAuth client with the redirect
`https://ai.baalvion.com/auth-bff/auth/oauth/google/callback`. Set on **auth-service**:
`GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` and
`OAUTH_GATEWAY_APP_ORIGINS=https://ai.baalvion.com`. Deploy the auth-gateway before the website.
The button appears by itself once the keys work.

## Automatic content check

Needs only the OpenAI key (the check itself is free). Switch on in **Admin → Settings**. Say in the
privacy policy that content is sent to OpenAI for checking before you do.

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
