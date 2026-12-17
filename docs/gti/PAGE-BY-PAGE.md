# GTI — page by page to a working trade platform

Started 2026-12-15. The order is fixed by the owner: finish one item, test it, then start the next.
An item is finished only when it works end to end; code waiting on a partner or key is "waiting", not done.

| # | Item | State |
|---|------|-------|
| 1 | No screen pretends to work | Live 2026-12-15 (PR #1085) |
| 2 | The "Who are you?" choices all lead somewhere | Live 2026-12-16 (PR #1100) |
| 3 | One complete order: quote, deal, order, shared order screen | In progress: order service linked to the trade service on live 2026-12-16; owner is testing with a buyer and a seller account; order messaging live 2026-12-17 (PR #1138, migration 091) |
| 4 | Documents and product quality on the order | Live 2026-12-17 (PR #1146, migration 092). Treat uploads as test files until storage, encryption key and virus scanner are set (see below) |
| 5 | Truck and container request to a partner | Built and tested on my computer (migration 093); waiting for owner's yes to deploy. Needs a real logistics company to answer; no alerts are sent to partners yet (they see requests in their inbox) |
| 6 | Customs broker and product rules | Built and tested on my computer (migrations 094 and 095); waiting for owner's yes to deploy. Customs broker request works like the truck request. Product rules show only what is checked against an official page: today that is the India export rules for rice (APEDA). No rice import rules for the UAE and no onion rules are loaded yet. No real customs broker is registered yet |
| 7 | Shipping line, ship tracking, payment | Not started |

## Item 1 — what changed

- The catch-all store in trade-service is closed. It used to accept any name and any data. Now only
  shipment alerts and finance events are served; every other unknown name answers `501 NOT_AVAILABLE`.
- Invented figures, buttons that did nothing and made-up company names were removed from the pages that
  stayed.
- Pages with nothing real behind them are switched off in `src/lib/launch-scope.ts`. No code was deleted.

## Item 2 — what changed

- Each "Who are you?" choice now links to a real form: buyer and seller to `/register`, brokers and carriers to
  `/onboard/logistics`, banks, insurers and customs to `/onboard`, regulators to `/onboard/government`. Baalvion staff
  accounts are created by the platform team (the choice says so).
- Institution applications used to ask for a password and throw it away, so an approved organization had no owner and
  nobody could sign in. The password field is gone. New staff action: **Invite owner** on the organization page
  (`POST /platform/organizations/:orgId/owner-invite`). The owner gets an email and sets their own password.
- The fake "compliance screening" animation and the document step that never uploaded anything are removed from the
  institution form. The review team asks for documents by email.
- The old buyer and seller wizards played made-up verification steps. They are switched off; `/register` is the sign-up.
- Banks, insurers, customs bodies and regulators land on `/institution`, a page that says what is open to them today,
  instead of "This account type is not available yet".
- Bug fixed: opening or refreshing `/platform/organizations/...` (the staff approval queue) showed "Please sign in"
  because `/platform` is a public marketing prefix.
- Still open: a `customs_broker` organization type, and role-specific consoles for these institutions (they need item 3).

## Switched off, and what brings each back

| Screen | Needed before it returns | Item |
|---|---|---|
| Messages | A conversation both companies can see, tied to an order | 3 |
| Agent marketplace and service requests | Real requests sent to a named partner | 5 |
| Contracts | A stored contract with signatures from both sides | 4 |
| Field operations | Driver and pickup records from the truck request | 5 |
| Approvals, policies, permissions | A real rule engine checked by the backend (see GOVERNANCE-POLICY-STORE-SCOPE.md) | later |
| Organizations, tenants, platform admin | Superseded by Platform organizations and Onboarding | later |
| Master data | Edit screen over the real ports and countries tables | 6 |
| Integrations and webhooks | Partner API connections | 5, 7 |
| Collaboration, escalations | Escalation records with an owner and a deadline | later |
| SLA, SOC, security command, identity, certification, business units, records, design, ecosystem, AI oversight, platform status, compliance risk | No data source exists | later |

## Needed from the owner

Nothing is needed to finish item 1 or item 2. Later items need the following. Put keys in the credentials
folder or the server `.env`; do not paste them into chat.

| Item | Needed | Why |
|---|---|---|
| 3 | Two settings on the live server: `JOURNEY_INTERNAL_SECRET`, `JOURNEY_TRADE_URL` (I can generate and set them when you approve) | Live orders are not connected to the shared order screen |
| 3 | Two real accounts (one buyer, one seller) for the live test | Signed-in live behaviour is untested |
| 4 | Where uploaded files are kept: a storage bucket (any S3-compatible one) with its access keys, as `DOC_STORAGE_PROVIDER=s3` plus `DOC_S3_BUCKET`, `DOC_S3_ACCESS_KEY_ID`, `DOC_S3_SECRET_ACCESS_KEY` (and `DOC_S3_ENDPOINT` if it is not AWS) | Today files sit on the container's own disk and are lost if the container is rebuilt |
| 4 | A new `DOCUMENT_ENCRYPTION_KEY` (32 random bytes, base64). I can generate it; you save it in the credentials folder | Without it files are stored unencrypted, and losing the key later makes stored files unreadable |
| 4 | A virus scanner (ClamAV) running next to the trade service, `DOC_VIRUS_SCAN_PROVIDER=clamav` | Today the scan setting is `none`: only the test virus file is caught |
| 5 | A truck company and a freight forwarder that agree to receive requests: company name, contact email, lanes and prices they cover | Nobody receives a request today |
| 5 | Their API details, only if they have an API. Without one they use a Baalvion login | |
| 6 | A licensed customs broker in India and one in the UAE, with how they accept filings | Customs cannot be filed without them |
| 6 | The first products (for example rice, onion) with their HS codes | Export and import rules are loaded per product, from official sources only |
| 7 | Ocean carrier API account (Maersk first) | Real rates, bookings, bill of lading |
| 7 | Ship position (AIS) provider key | Live tracking |
| 7 | Payment provider live credentials, and a bank partner for letters of credit | Money movement |
| any | `NTFY_TOPIC` on app-commerce | Alerts when the daily sanctions list refresh fails |

## Not verified

- Signed-in behaviour on the live site.
- Whether the live backup covers the trade database and has been restored.
