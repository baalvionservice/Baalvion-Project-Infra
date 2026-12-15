# GTI — page by page to a working trade platform

Started 2026-12-15. The order is fixed by the owner: finish one item, test it, then start the next.
An item is finished only when it works end to end; code waiting on a partner or key is "waiting", not done.

| # | Item | State |
|---|------|-------|
| 1 | No screen pretends to work | Done locally and tested 2026-12-15 (not committed, not deployed) |
| 2 | The "Who are you?" choices all lead somewhere | Not started |
| 3 | One complete order: quote, deal, order, shared order screen | Not started |
| 4 | Documents and product quality on the order | Not started |
| 5 | Truck and container request to a partner | Not started |
| 6 | Customs broker and product rules | Not started |
| 7 | Shipping line, ship tracking, payment | Not started |

## Item 1 — what changed

- The catch-all store in trade-service is closed. It used to accept any name and any data. Now only
  shipment alerts and finance events are served; every other unknown name answers `501 NOT_AVAILABLE`.
- Invented figures, buttons that did nothing and made-up company names were removed from the pages that
  stayed.
- Pages with nothing real behind them are switched off in `src/lib/launch-scope.ts`. No code was deleted.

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
