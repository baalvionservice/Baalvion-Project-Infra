# Baalvion RankDesk (beta): status notes

Internal SEO console. Working name chosen 5 December 2026; trademark and domain not checked.

- Backend: `Backend/services/ecosystem/seo-service` (port 3124, schema `seo`)
- Panel: `Frontend/seo-console.baalvion.com` (port 3125)
- Branch: `feat/seo-console-foundation`
- Audit scripts copied from AgriciDaniel/claude-seo, commit b209a09, MIT (`engine/vendor`)

## What works, and how it was checked (6 December 2026)

| Feature | Checked by |
|---|---|
| Audits, issues, health score, pages, CSV export | Browser run against live sites |
| Real sign-in through auth-service and auth-gateway, wrong password refused, non-admin refused, sign-out | Browser run, 17 of 17 checks |
| Roles, invitations, beta admin-only mode | Database tests |
| Followed keywords and their positions | Database test; adding and removing in the browser |
| Daily Google sync | Database test with a stand-in |
| Search Console, Analytics, PageSpeed | Tests with simulated replies only |
| Bing, DataForSEO (volumes, backlinks, competitors) | Tests with simulated replies only |
| AI suggestions (claude-opus-5-5) | Real SDK against a local stand-in; never against Anthropic |
| Separate workspace per customer, enforced by the database (row-level security) | Database tests with unfiltered queries; browser run as an outside customer, 11 of 11 checks |
| Website ownership check (DNS TXT record) | Database test with a stand-in DNS answer; refusal checked in the browser. A real record has not been tried |
| Plan limits: websites, pages, audits a day, paid lookups | Database tests |
| Free one-page check for anyone, report page, AI search access, "fixed since last check" | Database and Python tests; browser run on a live site |
| Detailed report: scores by area, search preview, words used on the page, headings, links, images, server and security headers, social tags, passed checks | Python test; browser run on a live site |
| Agency form embedded in another website, enquiries, name and colour | Database tests; browser run, 10 of 10 checks including the free check |
| Plans (month or year) bought through the central payment service; renewal adds time; end of term returns to free | Database tests; payment-service Java tests (9 pass); browser purchase against a stand-in payment service and page, 8 of 8. No real provider used |
| Account sign-up and email confirmation screens | Browser run with the local auth service; no email is sent locally, so confirmation was done in the database |
| Central support desk widget | The real widget file loaded against a stand-in desk. Not tried against admin-service |
| Public website (home, features, pricing, about, contact) and draft privacy, terms, refund pages | Browser run, 20 of 20 including the customer screen |
| Refunds through the central service, customer and payments screen for the company, renewal reminder | Database tests with a stand-in; no real refund. Reminder not seen in a browser |
| RankDesk brand for sign-up emails and its verification link | Templates rendered; sign-in mailer and notification tests pass; no email sent |
| Branded client report, saved as PDF | Database test; browser run with a real audit, PDF produced |
| AI crawler log tool and local business structured data tool (in the browser) | 2 tests; browser run |
| Security fixes: free-check limits and per-account request limits | 4 tests, see SECURITY-REVIEW.md |
| Email alerts, monthly summaries, renewal mail, personal email choices | Database tests with a stand-in notification service; choices checked in the browser. No email sent |
| Link suggestions and the answer checklist | Python tests; browser runs on a real site |
| Reading script-built pages in the free check, with the browser cut off from the network | Hostile-page test; real run on a public script-built test page; browser run |
| Read-only API with keys | Database tests; browser run through the public address |
| PayPal in the central payment service, RankDesk's PayPal buying and return step, PayPal in the admin key vault | 9 PayPal tests and 2 service tests against a stand-in PayPal server; 47 Java tests in all; browser purchase 6 of 6 with stand-ins |
| Client logins (invite, sign in, see assigned websites' reports only) | 4 database tests including 14 refused routes; browser run 5 of 5 |
| Ten help guides, linked from the website and the console | Public-site browser run, 25 of 25 |
| Action plan: ranked fixes, approval, confirmed by the next audit, before and after | 3 unit and 4 database tests; browser run 5 of 5 |
| Site map: pages, links and topic groups drawn from each audit | 3 unit tests; real audit of a 59-page site; browser run 5 of 5 |
| Opportunities: close-to-page-one queries, low click rate, intent and keyword groups from Search Console | 4 unit tests; browser run with stand-in numbers, 4 of 4. Not tried with real Search Console data |
| Audits in a separate process (`pnpm run worker`) | Written; not run on its own yet |
| Docker images (built 5 December, before workspaces; rebuild before release) | Both built; backend migrated and answered, panel served the sign-in page |

Totals: 24 JavaScript and 3 Python tests without a database, 42 with one, and 2 for the browser tools. Admin browser run after the workspace change: 17 of 17.

## Not verified or not built

- No outside service has been called with a real key.
- Nothing is deployed. Nothing is pushed.
- Owner's decision, 6 December 2026: payments and support stay central. RankDesk is registered in
  `@baalvion/sites` (id `rankdesk`, proposed address seo.baalvion.com, not live).
- PayPal is now in the central payment-service (written 6 December 2026, never run against PayPal itself).
  It cannot charge Indian rupees. No automatic renewal.
- A refund made directly in the payment panel does not remove the plan; use the Customers screen.
- PayPal takes US dollars and 23 other currencies, not rupees; with only PayPal on, nothing can be sold in rupees.
- Paid plans do not yet include search-volume, backlink or AI lookups: their cost is not measured.
- Sign-up emails: deploy auth-service and notification-service and set `FRONTEND_URL_RANKDESK`.
- No search volume, traffic estimate, ranking keywords or backlinks for other people's sites without a
  DataForSEO account. A whole-domain overview screen is not built.
- No privacy policy or terms. Needed before the enquiry form is used by the public.
- The public pages carry `noindex`; lift it for `/check` only, at public launch.
- No daily rank tracking of the whole web: positions come from Search Console.
- Audits read server HTML only; content added by browser scripts is not seen.
- Invitations are for later: while `SEO_ADMIN_ONLY=true` only admins get in.
- Customers are for later too: that needs `SEO_ADMIN_ONLY=false` and `SEO_SIGNUP_OPEN=true`.
- The panel has no page to register a new Baalvion account; a customer needs an existing one.
- Customers cannot connect their own Google or Bing accounts; the company's keys serve only the
  company workspace. New customer workspaces get no paid lookups.
- The request rate limit counts by network address, which behind the gateway is shared.
- Operators (`super_admin`, `platform_admin`) see the company workspace only, not customers'.

## Costs and limits

DataForSEO and Claude are billed per use. Both are off until their keys are set, DataForSEO buttons are
for admins and ask for confirmation, and each has a daily request ceiling (`DATAFORSEO_DAILY_LIMIT`,
`AI_DAILY_LIMIT`). A ceiling counts requests, not money. Search volumes default to India
(`DATAFORSEO_LOCATION_CODE=2356`).

## Local run (owner's Mac)

`~/Desktop/baalvion-seo-preview/start.sh`, then http://localhost:3125. It uses the real local
auth-service. The admin login is in `admin-login.txt` beside the script; optional keys go in
`keys.env` there. Neither file belongs in git. Data lives in local schema `seo_preview`.

## Going live (not done; needs the owner's go-ahead)

1. Commit, push, open a pull request, pass CI.
2. Choose the address (suggested: `seo.baalvion.com`) and add DNS.
3. Build both images off the server (builds overload it) and copy them across.
4. Create a database role and schema `seo` for the service; set `DB_*`. Migration 004 also creates
   the role `seo_tenant`, so whoever runs migrations needs `CREATEROLE` (or an administrator creates
   `seo_tenant` first and grants it to the service role).
5. Server settings: `NODE_ENV=production`, `SEO_ADMIN_ONLY=true`, `JWT_PUBLIC_KEY`, issuer and
   audience as the other services, optional provider keys.
6. Add `SVC_SEO` to the live auth-gateway, rebuild it, and add the new address to its allowed origins.
7. Panel container: `GATEWAY_ORIGIN` pointing at the gateway.
8. Admin sign-in uses existing Baalvion accounts with `super_admin` or `platform_admin`. Create a
   dedicated live admin with a new strong password and two-step sign-in; do not reuse the local one.
9. Free check: set the same long random `SEO_PUBLIC_KEY` on service and panel, `SEO_SERVICE_ORIGIN`
   on the panel (internal address), and `CLIENT_IP_HEADER` to the header our proxy sets with the
   visitor's address (`x-forwarded-for` behind Caddy as on the live server, where Caddy replaces any value
   the visitor sends; `cf-connecting-ip` only if the domain is proxied through Cloudflare). Never expose the service's `/public`
   routes directly. Leave the key empty to keep the free check off.
10. Payments: set `PAYMENT_SERVICE_URL`, `INTERNAL_SERVICE_SECRET` (as payment-service has it),
    `SEO_PAYMENT_PROVIDERS`, and `SEO_USD_INR_RATE` for rupee-only providers. Rebuild payment-service
    and set `app.billing.rankdesk-fulfill-url` if the container is not `app-seo`. Add payment keys for
    site `rankdesk` (or rely on the global ones) and the provider webhooks. Confirm each account may
    charge US dollars. For PayPal: put the client id, secret and webhook id in the admin key vault
    (site `rankdesk`), add a webhook to `/v1/gateway/webhooks/paypal?site=rankdesk` for the PayPal
    capture events, apply `003_pcl_rail_paypal.sql`, and try the PayPal sandbox first (vault Mode `live`,
    Base URL `https://api-m.sandbox.paypal.com`). Rebuild `@baalvion/sites` wherever the payments panel runs, and set
    `PAYMENT_SPINE=true` after `pnpm run migrate:payments`. Make one small real purchase and refund it.
11. Support: in admin, enable the desk for RankDesk and set its support email; build the panel with
    `NEXT_PUBLIC_SUPPORT_WIDGET_URL` pointing at the live widget.js.
12. Opening to customers: `SEO_ADMIN_ONLY=false`, `SEO_SIGNUP_OPEN=true`, panel built with
    `NEXT_PUBLIC_SIGNUP_OPEN=true`. Only after privacy policy, terms and refund rule are published.
Script rendering: the server image is Alpine Linux, which the rendering library does not support.
    It needs a Debian-based image with `engine/requirements-render.txt`, a working browser sandbox,
    and `SEO_RENDER=true`. Until then leave it off; everything else works without it.
    Email: set `NOTIFICATION_SERVICE_URL`, `SEO_APP_URL` and `INTERNAL_SERVICE_SECRET` (the same one
    notification-service holds). Send yourself one test alert before opening to customers.
13. Public website: build the panel with `NEXT_PUBLIC_PUBLIC_SITE=true` and `NEXT_PUBLIC_SITE_URL`.
    After the owner and a lawyer approve the legal pages, also `NEXT_PUBLIC_LEGAL_APPROVED=true`.
14. Check: sign in, refused without sign-in, one audit.

## Live on the server (6 December 2026)

Deployed to srv2199148 (189.72.180.218) as the admin-only beta; sign-up, payments, email, customer
access and search indexing are all off.

- Own compose project in `/opt/baalvion/seo` (service, audit worker, website), like Sales and AI.
  Images built on the owner's Mac and loaded with `docker save | docker load`; never built on the server.
- Database: schema `seo` owned by the restricted login `seo_app` (no superuser, no create-role, no
  bypass of row-level security), plus the role `seo_tenant` that customer queries switch to.
  Created once by an administrator; `node migrate.js` then applies the 13 migrations.
- Shared sign-in service: image `identity-seo1` = the running `identity-reset1` plus one route line
  (`seo`, from `SVC_SEO`), `SVC_SEO` and the new address added in
  `/opt/baalvion/stack/docker-compose.platform-pin.yml`. Rollback: image `identity-reset1` and
  `docker-compose.platform-pin.yml.before-seo`.
- Caddy: the `seo.baalvion.com` block is in the repo copy and staged on the server as
  `Caddyfile.seo-pending`. It is applied after the DNS record exists.
- DNS: `seo` A record to 189.72.180.218, DNS only like `sales`. Done by the owner 6 December 2026; Caddy block applied the same day (certificate issued). Live at https://seo.baalvion.com, still `noindex`.
- `CLIENT_IP_HEADER=x-forwarded-for` in `seo-web.env`: checked that a faked header is not believed.
- Secrets live only in `/opt/baalvion/seo/seo.env` and `seo-web.env` (mode 600).
- Rollback of RankDesk: `cd /opt/baalvion/seo && docker compose down`; the `seo` schema can stay.
