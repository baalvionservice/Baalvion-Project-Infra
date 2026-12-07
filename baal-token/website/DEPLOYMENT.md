# BAAL website: production build and deployment

**Status: prepared only. Nothing has been deployed.** Publishing the site needs the owner's separate go-ahead. The site is static HTML and CSS. It creates no token, holds no keys and calls no blockchain.

## 1. Decide two values first

| Value              | Env var             | Rule                                                                                  | If unset                                                                |
| ------------------ | ------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Public site origin | `BAAL_SITE_URL`     | `https://<domain>`, public host, no path                                              | No canonical tags and no `sitemap.xml`                                  |
| Waitlist form URL  | `BAAL_WAITLIST_URL` | `https://` link to a third-party form that collects an email only (no payment/wallet) | Waitlist page says "not open yet"; the home button reads "not open yet" |

The build rejects `http://`, localhost and private addresses. Choose the waitlist provider and publish its privacy notice (counsel-reviewed) before setting `BAAL_WAITLIST_URL`. Replace the placeholders on `/legal` and `/contact` when real documents and channels exist.

## 2. Build

```bash
cd baal-token
pnpm install --frozen-lockfile
pnpm run verify                      # format, lint, typecheck, tests, secret scan, workflow policy, build
BAAL_SITE_URL=https://<domain> BAAL_WAITLIST_URL=https://<form-url> pnpm run build
```

Output: `baal-token/website/dist/` (19 files without `BAAL_SITE_URL`, 20 with it). Copy that directory as-is. It is self-contained.

## 3. Host on the Baalvion VPS (Caddy behind Cloudflare)

Production runs on the Hostinger VPS (`baalvion-prod`) with Caddy; see `docs/operations/vps-health-and-safe-deploy-runbook.md`. Do not use Vercel.

```bash
# from your machine
rsync -a --delete baal-token/website/dist/ baalvion-prod:/opt/baalvion/sites/baal/
```

Add a site block to the stack's Caddyfile (check which `caddy*` compose file owns the live config first, and edit it in place without `mv` or `sed -i`, because of the bind-mount inode trap):

```caddyfile
<domain> {
    root * /opt/baalvion/sites/baal
    encode zstd gzip
    file_server
    handle_errors {
        rewrite * /404.html
        file_server
    }
    header {
        Content-Security-Policy "default-src 'none'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
        X-Content-Type-Options nosniff
        Referrer-Policy no-referrer
        X-Frame-Options DENY
        Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()"
        Strict-Transport-Security "max-age=31536000"
    }
}
```

The Caddy container must mount `/opt/baalvion/sites/baal` read-only. Validate the config, then reload Caddy only after checking that no other site is affected.

## 4. DNS

1. Create an `A` record for `<domain>` (or `www`/subdomain) pointing at the VPS IP, **DNS-only (grey cloud)** first so Caddy can complete the Let's Encrypt challenge.
2. Confirm `https://<domain>/` loads with a valid certificate.
3. Then switch the record to proxied (orange cloud). Add a cache rule for static assets if wanted.

## 5. Post-deploy checks

```bash
curl -sI https://<domain>/ | head                      # 200, security headers
curl -s  https://<domain>/launch-status/ | grep -c "Not met"   # equals the number of unmet gates in token/vesting-program-gate.json
curl -sI https://<domain>/nope/ | head -1              # 404
curl -s  https://<domain>/robots.txt
```

Open the home page on a phone. Confirm the PRE-LAUNCH banner shows on every page and the waitlist button behaves as intended.

## Rolling back

Re-sync the previous `dist/` over `/opt/baalvion/sites/baal/`. The site holds no state.
