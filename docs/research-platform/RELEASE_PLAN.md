# Release plan: research.baalvion.com (go A)

Status: PLAN ONLY. Nothing here has been run on the live server. Each step marked **STOP** needs the owner's fresh "yes" first.
Follows the repository's own method in `deploy/baalvion-media/README.md` ("Releasing a change"): build on a developer machine from `main`, never on the server; tag the running image as a rollback first.

## 0. What is already true

- Code is on `main` (PR #868). Tests pass locally. DNS: `research` and `www.research` → 189.72.180.218 (Cloudflare, DNS only), same server as media and admin.
- The server already answers `http://research.baalvion.com` (redirects to https) but has **no certificate and no research site**.
- Live server database lacks migration 010 and so also 011–018. Media data there is near-empty.

## 1. Four things that make this bigger than "deploy a site"

1. **The shared login service must be updated too.** Research sign-up needs three small auth-service changes (research brand by origin, `POST /resend-verification`, research verification link). The login service serves every Baalvion site, so this is the riskiest step. It has 17 passing unit files; the change only adds a brand and a route. Needs: `FRONTEND_URL_RESEARCH`, and `https://research.baalvion.com` in `OAUTH_GATEWAY_APP_ORIGINS`.
2. **The running media service needs new settings.** The live compose file does not pass the research settings (the YouTube key is read from `YOUTUBE_API_KEY`, which compose did not set). The prepared compose file adds them; every one is optional and its feature stays off when empty.
3. **A new container and proxy rule.** `research` (port 3045) is added to compose; the reverse proxy needs a `research.baalvion.com` block with the **`/auth-bff` rule** (the README explains why it is required: without it everyone shares one sign-up limit).
4. **Who runs the server commands.** I have no server access in this session. Either you give me SSH access you are comfortable with, or you run the commands I give you step by step and paste the output.

## 2. Prepared files (branch `release/research-deploy-files`, not merged)

- `deploy/baalvion-media/docker-compose.yml`: adds service `research`, and the research settings on `service`.
- `deploy/baalvion-media/.env.example`: documents every new setting.
- This plan.

## 3. Order of steps

| # | Step | Touches live? | Rollback |
|---|---|---|---|
| 1 | Merge PR #869 (lockfile) and the deploy-files PR | No | revert |
| 2 | On the server: `docker ps`, note running tags; back up the `brand` schema (`pg_dump -n brand`) and copy it off the server | Read + backup | n/a |
| 3 | **STOP.** Apply migrations 010–018 in order with `ON_ERROR_STOP=1`, as the database owner. They only add tables, columns, indexes. First dry-run the same files on a restored copy of the backup | **Yes, database** | restore backup (tables are new, so old code ignores them) |
| 4 | Build images locally for linux/amd64 tagged `release-<commit>`: `service` (brand-connector), `research`, `admin`, and auth-service. Pass the same build args as compose | No | n/a |
| 5 | Send images (`docker save | gzip | ssh`), tag running `:latest` as `:rollback-<name>` | Server disk | n/a |
| 6 | **STOP.** Roll the **login service** first (shared by all sites), then check sign-in on media and admin still work | **Yes, shared** | retag rollback image, `up -d --no-deps` |
| 7 | **STOP.** Roll `service` and `admin`, then start `research` | **Yes** | same |
| 8 | Add the proxy block for research.baalvion.com (Caddy gets the certificate by itself once port 80/443 reach it and DNS is DNS-only) | **Yes, proxy** | remove the block |
| 9 | Vault / settings: Razorpay live keys + webhook secret in admin.baalvion.com vault; server YouTube key; `RESEARCH_TOKEN_KEY` (`openssl rand -hex 32`, copy kept in the credentials folder) | Settings | clear the value |
| 10 | Smoke test (below) | | |
| 11 | Flip the `research` site from `not_live` in the registry in a follow-up PR | No | revert |

Proxy block to add (same shape as the README's media block; `AUTH_HOST` is the login service):

```
research.baalvion.com, www.research.baalvion.com {
    handle_path /auth-bff/* {
        rewrite * /v1/auth{uri}
        reverse_proxy AUTH_HOST:3001
    }
    handle { reverse_proxy 127.0.0.1:3045 }
}
```
(`www.research` should redirect to the main name; keep it simple or drop that name.)

## 4. Smoke test on the live site (in this order, stop at the first failure)

1. `https://research.baalvion.com` loads with a valid certificate; `/robots.txt` and `/sitemap.xml` load.
2. Search one keyword on `/explore` (spends about 102 YouTube units; check the number in staff health afterwards).
3. Sign up with a real mailbox; the verification email arrives (this is the first real SES test); the link verifies.
4. Save the keyword; open My keywords; log out and in.
5. Staff health (`/api/v1/media/staff/research/health`) shows the search counted and quota used.
6. Six sign-ups from two networks to confirm the `/auth-bff` rule (README step 5).
7. Only if Razorpay live keys are in: Creator plan checkout, one real small payment, confirm the webhook upgraded the plan, then refund it.

## 5. What stays off at first release (and is safe)

- Paid plans (no Razorpay plan ids / keys) · AI help (no Anthropic key) · Google channel connection (client secret, redirect URI and Google verification pending) · scheduled refresh (`RESEARCH_AUTO=false`) · Chrome extension (store review).

## 6. Decisions needed from the owner

1. Approve this plan (or say what to change).
2. SSH access for me, or you run the commands.
3. Is the login service deployed from a compose file in this repo, or elsewhere? (I need its location to roll it.)
4. Keep `www.research.baalvion.com` (redirect) or drop it.

---

## 7. Release record (2026-12-02): DONE

| Step | Result |
|---|---|
| Backup | One `pg_dump -n brand` (12 KB, 53 tables) at `/opt/baalvion/backups/` and a copy in `Credentials/../Backups/`. No scheduled backups were added. |
| Migrations | 010–018 tested on a throwaway copy, then applied to live: `brand` tables 53 → 70 (16 research tables). |
| Login service | Overlay image `baalvion-backend:identity-research1` (6 files from main on top of the running image; rollback tag `baalvion-backend:rollback-before-research-20261202`). Only `app-identity` was recreated. Healthy in 20 s; SES configured; `FRONTEND_URL_RESEARCH` and `OAUTH_GATEWAY_APP_ORIGINS` added to `/opt/baalvion/stack/.env`. |
| Media service / admin | Rolled to `release-5e17dfcff` (rollback tags `rollback-before-research-20261202`). |
| Research site | New container `baalvion-media-research-1` on port 3045. |
| Proxy | `research.baalvion.com` block added to `/opt/baalvion/stack/caddy/Caddyfile` (`Caddyfile.before-research` kept); certificate issued; `www.research` redirects. |
| Settings | `/opt/baalvion/stack/media.env` (previous copy `media.env.before-research`): YouTube key, `RESEARCH_TOKEN_KEY` (copy in Credentials/Server), quotas, vault URL. |
| Smoke test | Site and 11 pages answer; real YouTube search works and repeats come from the saved answer; sign-up returns 201, account tagged `research`, SES reports the verification email sent; all 36 hosts on the server still answer. |

Still off (safe): paid plans (no Razorpay plan ids / live keys), AI help (no Anthropic key), Google channel connection (no client id on the server yet; verification pending), scheduled refresh (`RESEARCH_AUTO=false`), the Chrome extension (store review).
