# controlthemarket-service

Backend of Control The Market (controlthemarket.com), powered by Baalvion. Web app:
`Frontend/controlthemarket.com`. Separate from the media network (MCN) and from `ctm-service`.

## Run on your computer

Needs Docker running.

```bash
node scripts/local.mjs                # database, login service, API, website on :3130
node scripts/local.mjs admin <email>  # give a registered local account staff access
node scripts/local.mjs reset          # delete local data and test keys
```

## Checks

```bash
pnpm test                    # reward arithmetic and video link parsing
node e2e/journey.js          # full journey; fresh `reset`, then `local.mjs --no-web` running
node e2e/studio.js           # versions, creator queue, plans and card payments (stand-ins; see its header)
node e2e/reach.js            # send, review, publish to four platforms, view totals (stand-ins; see its header)
node e2e/mfa.js              # staff two-factor rule
```
Browser check (site running): `node Frontend/controlthemarket.com/scripts/ui-check.mjs <folder>`,
after `e2e/journey.js`. It also clicks through team, invoices and suggested lines when those are on.
One campaign through all three portals, from brief to reward: `node scripts/ui-flow.mjs <folder>` (same setup).
Sign-up, email verification, password reset and the home page: `node scripts/ui-signup.mjs <folder>` (stack started
with `CTM_REQUIRE_VERIFIED_EMAIL=true CTM_LOCAL_SMTP_PORT=3992`).

## Money rules

- All amounts are integer paise. Reward = verified views × rate per million, rounded down.
- A campaign row is locked while rewards are added; the database refuses rewards above the pool.
- The accrual limit is also held to the pool's share of money actually received.
- Payouts and refunds need two different staff. Audit events cannot be edited or deleted.

## Settings (production)

`JWT_PUBLIC_KEY` or `JWKS_URI`, `DB_*`, `CTM_PAYOUT_KEY` (32 bytes, base64; save it in the
credentials folder, losing it makes payout details unreadable), `AUTH_API_URL`, `SITE_URL`,
`CTM_MIN_PAYOUT_PAISE` (default 100000), `TRUST_PROXY_HOPS` (default 2 in production).
Migrations, in order: `001` to `007` in `migrations/` (rollback: the matching `.down.sql`, after a backup).

## Videos, versions and the creator queue

- Needs `ffmpeg` and `ffprobe`, plus a Latin and a Devanagari font (`CTM_FONT_FILE`, `CTM_DEVANAGARI_FONT_FILE`; a Linux image needs DejaVu and Noto Sans Devanagari).
- Files are kept in `CTM_MEDIA_DIR` (include it in backups). Old videos can be deleted (see below).
- Every upload needs a rights confirmation; the sender also says whether it shows AI-generated people or scenes.
- One version per opening line, look (12, see `STYLES` in `lib/video.js`), shape and starting point,
  up to 360 at a time. `CTM_CREDITS_PER_VERSION`
  (default 1) is charged to brands; staff-made versions are free.
- Card payments (plans and campaigns): `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`;
  webhook `<site>/api/public/payments/webhook`, event `payment_link.paid`. Off without keys.

## Publishing and views

A platform is off until its keys are set. Redirect address for each:
`<site>/api/public/social/{youtube|instagram|facebook|tiktok}/callback`.

| Platform | Settings |
|---|---|
| YouTube | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `CTM_YOUTUBE_PRIVACY` (default public) |
| Instagram, Facebook | `META_APP_ID`, `META_APP_SECRET`, `META_API_VERSION` (default v23.0; check it is still supported) |
| Instagram (sign in on Instagram itself) | `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`: the Instagram app id and secret, not the Meta ones. Redirect: `<site>/api/public/social/instagram/callback` |
| TikTok | `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` |

- Staff publish in one click to YouTube, Instagram and Facebook, only for creators who joined the campaign
  and allowed automatic posting. TikTok creators post their own, choosing privacy and confirming.
- One post per account per campaign; `CTM_DAILY_POSTS_PER_ACCOUNT` (default 2) per day;
  `CTM_PUBLISH_CONCURRENCY` (default 3) uploads at once. An interrupted upload is marked failed, not repeated.
- Views are read every `CTM_VIEW_SYNC_HOURS` (default 6) and shown as reported. Rewards use only counts
  staff have confirmed.
- Where a person has several Facebook Pages, they choose which one; the first is used until they do.

## Platform approvals to apply for (check current rules on each developer site)

All four are built. They are tested only against local stand-ins, never against the real platforms
or the real Razorpay.

| Platform | Needed for public posting |
|---|---|
| YouTube | Google Cloud project, OAuth consent verification (youtube.upload, youtube.readonly), YouTube API compliance audit; uploads stay private until audited; daily quota limits uploads |
| Instagram | Meta app, business verification, app review for content publishing and insights; professional accounts linked to a Page only |
| Facebook | Same Meta app and review; posts go to Pages, not personal profiles |
| TikTok | Developer app, Content Posting API review; unaudited apps can only post privately |

## Team, emails, invoices, tax, payouts, plans and checks

Each part is off until its settings are set. Admin > Overview shows what is switched on.
All of them are tested only against local stand-ins.

| Part | Settings |
|---|---|
| Email notices and invitations | `CTM_EMAIL_SENDING=on`, plus the settings of `@baalvion/email` |
| Tax invoices and credit notes (rupees only) | `CTM_COMPANY_NAME`, `CTM_COMPANY_ADDRESS`, `CTM_COMPANY_GSTIN`, `CTM_GST_PERCENT`, `CTM_GST_SAC` (optional) |
| Tax held from creator payouts | `CTM_TDS_PERCENT`, `CTM_TDS_NO_PAN_PERCENT`, `CTM_TDS_THRESHOLD_PAISE` (yearly, per creator) |
| Payouts through RazorpayX | `RAZORPAYX_ACCOUNT_NUMBER`, `RAZORPAYX_KEY_ID`, `RAZORPAYX_KEY_SECRET`, `RAZORPAYX_WEBHOOK_SECRET` |
| Monthly credit plans | The Razorpay settings above, with Subscriptions enabled on the account |
| Suggested lines (AI) | `ANTHROPIC_API_KEY`, or the central vault (`CMS_INTERNAL_URL`, `INTERNAL_SERVICE_SECRET`); `CTM_AI_MODEL`, `CTM_AI_DAILY_PER_BRAND` (default 20) |
| Deleting old videos | `CTM_MEDIA_KEEP_DAYS` (days after a campaign ends; 0 keeps everything) |

- Webhook `<site>/api/public/payments/webhook` takes `payment_link.paid`, `subscription.*` and `payout.*`.
- Amounts paid by brands are treated as tax included. **An accountant must confirm this, the GST rate,
  the invoice format and the TDS rate and limit before any of them is switched on.**
- A payout the gateway did not answer clearly stays "sending"; sending it again uses the same key, so
  it cannot be paid twice.
- Unusual views (sudden jump, views removed, very few likes and comments, a typed count above the
  platform's) hold that post's reward until staff decide. The limits in `lib/signals.js` are starting
  values to be tuned on real campaigns.
- Test these parts with `node e2e/business.js` (see its header).

## Not built

E-invoicing and GST or TDS return filing, payouts outside India through a gateway, and finer team
roles than owner and member.

## Settings needed on the central login service before going live
Without these, sign-up and reset emails link to another Baalvion site. Keep the values already there
and add this site:
- `CORS_ORIGINS`: add `https://controlthemarket.com`
- `FRONTEND_URL_CTM=https://controlthemarket.com`
- `RESET_PAGE_BRANDS`: add `ctm` (the default is `brand-connector,media-admin`)
