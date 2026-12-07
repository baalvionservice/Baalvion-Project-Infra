# Baalvion RankDesk: from internal tool to public product

Written 5 December 2026. Owner's wish: a complete product for any website and local business, aiming
to rank among the best tools of its kind. Owner says required services will be bought.

## Aim

No ranking can be promised. The target is to be clearly the best choice for one group first
(owners and agencies, worldwide).
Measures to track: sign-ups, businesses active each week, paying customers, fixes completed, renewals.

## Gap

Each customer now has a separate workspace (6 December 2026), but phase 1 is not complete: account
registration, browser rendering and a security review are still missing. Sign-up stays switched off
(`SEO_SIGNUP_OPEN=false`, `SEO_ADMIN_ONLY=true`) until then.

Phase 1 progress: done are workspaces with database-enforced isolation, creating a workspace,
website ownership check, per-customer limits, and a separate audit worker process. Left are account
registration and browser rendering.

Owner's decision, 6 December 2026: worldwide from the start, for owners and agencies. See
BUSINESS-PLAN.md for the offer, prices and build order.

## Phases

| Phase | Contents | Done when |
|---|---|---|
| 1. Customer foundation | Separate workspace per customer with database-enforced isolation, sign-up, website ownership check, per-customer limits, audit workers separate from the web service, browser rendering for script-built pages | One customer cannot reach another's data in tests |
| 2. Local business | Business profile details, local search positions by area, map grid, reviews, name-address-phone consistency, local structured data, plain-language task list | A shop owner can follow it without SEO knowledge |
| 3. Full research | Keyword discovery, rank tracking on a schedule, backlinks, competitor gaps, content briefs | Checked against real provider data |
| 4. Business | Plans, payments, usage metering by cost, branded PDF reports, agency accounts, email alerts | A payment grants and removes access correctly |
| 5. Launch | Public website, privacy and terms, support, monitoring, backups, security review, small paid pilot | Pilot businesses use it for several weeks |

## To obtain

| Item | Why | Check before buying |
|---|---|---|
| DataForSEO | Volumes, backlinks, competitors, positions, map results | That showing the data to paying customers is allowed |
| Claude API key | Suggestions and briefs | Cost per customer |
| Google service account, PageSpeed key | Search, traffic, speed | Customers connecting their own Google needs OAuth consent and Google's verification |
| Google Business Profile API | Local profiles and reviews | Access requires Google's approval; apply early |
| Server capacity | Crawling and rendering | Separate from the server running the other sites |
| Name and domain | "RankDesk" is unchecked | Trademark and domain search |

## Open decisions

1. Monthly budget ceiling for paid data while building.
2. Which payment provider takes the subscriptions.
