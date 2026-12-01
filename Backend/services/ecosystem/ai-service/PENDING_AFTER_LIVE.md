# ai.baalvion.com: what is live, what is not, what is left

Written 1 December 2026, when the site was installed on the server. Update this file as items close.

## Where it stands

**Live since 1 December 2026** at https://ai.baalvion.com. https://www.ai.baalvion.com redirects to it.
Certificates are from Let's Encrypt and renew by themselves.

Checked in a headless browser, signed out, desktop and phone size: public pages, sign-in and sign-up
screens, a wrong password, and that the dashboard and admin send a visitor to sign in.

**One setting to change.** In Cloudflare, `ai` has the orange (proxied) cloud on. Switch it to grey,
"DNS only", like `www.ai`. With it on:

- Cloudflare adds a Google tag to the home page that is not part of our code. The site's security
  rules block it, which shows as an error in the browser console.
- Our server sees Cloudflare's addresses instead of visitors', so sign-in and request limits are
  shared between strangers and the login records show the wrong address.

## What visitors can and cannot do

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

- A real person signing up, receiving the email, verifying and signing in.
- The owner's own account and admin console.
- Signed-in pages were checked on the server with a stand-in sign-in against a temporary database,
  which was then deleted. That is not the same as a real person using the site.
- Anything involving a real AI provider, payment company or social platform. All of that was only
  ever tested against stand-ins.

## Your tasks

Never send keys or passwords in chat. Where each goes: [KEYS.md](KEYS.md).

Do first:

1. Switch the `ai` record to grey (DNS only).
2. Sign in at ai.baalvion.com with your own account and open the admin console.
3. Have a lawyer read the Terms and Privacy pages. **They are public now**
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

- On phones, the squares graphic on the home page runs behind the headline and paragraph and makes
  them harder to read.
- The home page is large (about 700 KB, 96 KB compressed) and has not had a speed test.
- **Tenant separation in the database is missing on 16 tables** (CI job "Tenant RLS Coverage
  Audit" fails on `main` until fixed): `organization_members`, `workspace_invites`,
  `content_folders`, `brands`, `brand_snippets`, `social_profiles`, `hashtag_sets`,
  `publishing_queues`, `posts`, `workflows`, `workflow_runs`, `social_oauth_states`,
  `social_connections`, `publish_events`, `workflow_schedules`, `media_tasks`. They need
  `ENABLE` and `FORCE ROW LEVEL SECURITY` with a tenant policy. Run
  `node Backend/scripts/tenant-isolation-audit.mjs`. Whether the application queries already
  filter every one of them by organisation has not been checked as part of this note.
- The `ai.baalvion.com` Docker check fails in CI because `SITE_URL` is not passed to the build.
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
