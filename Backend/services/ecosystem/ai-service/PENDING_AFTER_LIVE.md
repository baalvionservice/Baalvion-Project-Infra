# ai.baalvion.com: what is live, what is not, what is left

Written 1 December 2026, when the site was installed on the server. Update this file as items close.

## Where it stands

The website, service, background worker and database are running on the server, and the shared
sign-in knows about ai.baalvion.com.

**Nobody can open the site yet: the two DNS records are missing.** In Cloudflare, under
baalvion.com, add:

| Type | Name | Address | Proxy |
|---|---|---|---|
| A | `ai` | 189.72.180.218 | DNS only (grey cloud) |
| A | `www.ai` | 189.72.180.218 | DNS only (grey cloud) |

"DNS only" matters: Cloudflare's free certificate does not cover `www.ai`.

After the records exist, the web server rules still have to be added (they are written and
rehearsed, `deploy/Caddyfile.single-domain.example`) and both addresses checked.

## What visitors will and will not be able to do

| Works | Switched off or not working |
|---|---|
| Public pages, model list, prices, documentation | Making anything with AI (no provider key) |
| Sign up and sign in | Buying credits or plans (no payment keys) |
| Dashboard, projects, teams, uploads, brand settings | Publishing to social platforms (no platform apps) |
| Developer API keys | Caption and text writing (no writing model) |
| Admin console for the owner | Sign in with Google (not released) |
| Virus scan of uploads | AI content check (needs an OpenAI key) |

The site shows: "Early access: AI generation, payments and social publishing are not switched on yet."
Sign-up is open. It can be closed in Admin.

## Not tested on the real site

- Opening it in a browser at its own address (needs DNS).
- A real person signing up, receiving the email, verifying and signing in.
- The owner's own account and admin console.
- Signed-in pages were checked on the server with a stand-in sign-in against a temporary database,
  which was then deleted. That is not the same as a real person using the site.
- Anything involving a real AI provider, payment company or social platform. All of that was only
  ever tested against stand-ins.

## Your tasks

Never send keys or passwords in chat. Where each goes: [KEYS.md](KEYS.md).

Do first:

1. Add the two DNS records above.
2. Sign in at ai.baalvion.com with your own account and open the admin console.
3. Have a lawyer read the Terms and Privacy pages. **They will be public as soon as DNS is added**
   and have not been reviewed. Decide the refund policy, support email and company name to charge under.

To switch on AI making:

4. fal.ai account, credit and keys. Ask fal in writing whether you may serve your customers; without
   a yes, its models can be tested by staff but not offered. Wording:
   [PROVIDER_INTEGRATION_STATUS.md](PROVIDER_INTEGRATION_STATUS.md).
5. One writing provider key (Anthropic, OpenAI or Google) for captions and translation, with the
   same written permission.
6. An OpenAI key if you want the content check.
7. Other providers, one at a time, each needing a key, a test run, its terms read and permission.

To take money:

8. Razorpay test keys, then live keys and the webhook secret. Do not take live payments before at
   least one AI model is open to customers.
9. GSTIN, whether prices include GST, pack prices and monthly credits per plan.
10. PayPal, only if you want dollar sales.

Later:

11. Apply for publishing access at Meta, Google/YouTube, TikTok, LinkedIn, X and Pinterest. Each
    reviews separately and takes time.
12. Google sign-in keys.

## Our tasks (development)

Soon after going live:

- Add the web server rules once DNS exists; check certificates for both addresses.
- Push this work and open pull requests. **It exists only on this laptop** (more than 60 commits on
  local branches ending at `feat/ai-go-live`) and in the server's images. Needs your go-ahead.
- Merge before anyone rebuilds the shared backend image from `main`, or the rebuild drops the AI
  sign-in route.
- Schedule `scripts/check.js` as monitoring, and `scripts/backup.sh` when you want backups. The
  database tables and the uploaded files are not on any backup schedule.
- Check in Admin → System health that the visitor address shown is right (rate limits use it).

Before opening to the public properly:

- Move files from the server's disk to a private storage bucket (Cloudflare R2).
- Release Google sign-in. It changes sign-in code shared by every site and needs review first: it
  voids the password of an account whose email was never verified when Google is linked to it.
- The browser sign-out fix is in a shared package; other sites get it only when rebuilt.
- Dependency audit, independent penetration test, load test with real work.
- Strip hidden information from video and audio uploads (only images are cleaned).
- First real run for each provider, then fill in real costs and prices.

## Not built

From the master directive (full list in [DIRECTIVE_CHECKLIST.md](DIRECTIVE_CHECKLIST.md)):

- AI video-editing models.
- Automatic highlight detection in long videos, and captions burned into video.
- One-button thumbnail maker.
- More than one account per social platform on a single post.
- Single sign-on for companies.
- Model recommendations backed by real benchmarks (needs real usage data).
- Dollar subscriptions, and dollar sales added into the rupee revenue totals.
- JavaScript and Python SDKs published to npm and PyPI (the files exist on the site).

Not in the directive: referrals, blog, other languages, marketing pages for the newer features.

## For whoever works on the server

| Thing | Where |
|---|---|
| Server | `root@189.72.180.218` |
| Settings and compose files | `/opt/baalvion/ai/` (`ai.env` holds secrets, mode 600) |
| Start or update | `docker compose -f docker-compose.yml -f docker-compose.single-domain.yml up -d` |
| Images | `baalvion-ai-service:local`, `baalvion-ai-web:local` (built on the laptop, never on the server) |
| Database | schema `ai` in `baalvion`, account `ai_app` |
| Uploaded files | Docker volume `baalvion-ai_ai-files` |
| Sign-in change | image `baalvion-backend:identity-ai2`, pinned in `docker-compose.platform-pin.yml` |
| Copies taken before the change | `/opt/baalvion/backups/ai-golive-20261201/` (includes a full database dump) |

Always pass `-f docker-compose.platform-pin.yml` to compose commands for the shared backend.

Do not build from `git archive` without this branch's `.gitattributes`: the old rule left the
website's `/docs` page out of the image.

Undo:

- Take the AI site offline: `docker compose ... down` in `/opt/baalvion/ai/` (keeps data).
- Undo the sign-in change: copy the files in `identity-originals/` back into the running container,
  restart `auth-service` and `auth-gateway` with
  `pm2 restart /app/pm2/identity.config.js --only <name> --update-env`, and set the pin back to
  `identity-authz1`.
