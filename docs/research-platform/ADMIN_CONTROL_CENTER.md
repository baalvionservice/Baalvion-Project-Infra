# Research control center (media-admin.baalvion.com → "Research platform")

One screen in the existing staff console (Administration group, needs `research.read`; changes need `research.manage`). It reuses the console's own login, roles, audit log and support desk instead of duplicating them.

| Need | Where |
|---|---|
| User management | People tab: find, open an account, set plan, give free days, suspend / reinstate |
| Channel connection statistics | AI and providers tab: counts, freshness, sync problems (no tokens, no analytics) |
| Subscription management | Plans tab: subscriptions, payments, plans, limits, prices (per currency and period) |
| Trial management | Free access tab: trial days, per-network limit (0 turns the trial off) |
| Referral management | Free access tab: reward days, caps, referral list with reasons |
| Coupon management | Coupons tab: create, switch on/off, attach Razorpay Offer, usage |
| Fraud monitoring | Risk signals tab: networks with many trials (hash prefix only), heavy referrers, repeated failed payments, busy coupons |
| Feature access | Plans tab (per-plan limits, 0 = off) and Switches tab (global on/off, with a reason) |
| AI usage and credits | AI and providers tab: calls, failures, credits, cost, top users, failure reasons |
| Provider / API status and failures | AI and providers tab: YouTube allowance, AI failure rate, payments webhook, Google connect |
| Revenue analytics | Overview tab: recorded payments per currency (never summed across currencies) |
| User activity | AI and providers tab: active people 7/30 days, daily series |
| Support, audit, roles | Existing screens (Support desk, Audit log, Team and roles), linked from Overview |
| System health | Overview (last 24 hours) and the existing "Reports and system" screen |

## Feature switches
`POST /staff/research/features {ai|risk|workspace|business|connect|referrals|coupons|billing: boolean, note}`, stored in `media_research_settings` (key `features`), read with a 15 s cache. Off means a 503 `FEATURE_OFF` with a plain message; the plan response carries `features` so the site can react. Never blocked: cancelling, billing history, disconnecting a channel, export, deletion. Every change is audited with its reason.

## Read endpoints (all `research.read`, counts and operational facts only)
`GET /staff/research/admin/{overview,channels,fraud,ai,providers,activity}?days=`, `GET /staff/research/users/:id` (needs `research.manage`).

## Limits to know
- Fraud numbers are signals for a person to review, not proof. Networks are a short hash prefix, never an IP.
- "Configured" for a provider means credentials are present, not that it is reachable right now. Failure rates come from calls Baalvion actually made.
- The people list and account view never show keywords, projects, files, deals or channel analytics.
- Permissions use the existing roles (`analyst`, `auditor` and similar read; `creator_manager` and above manage). No new role was added.
- The UI was type-checked, but the console's dependencies are not installed in this workspace, so it has not been rendered in a browser. Please click through it once locally.
- Not built here: a revenue chart over time (only the last-N-days totals), exporting these tables, and email alerts when a provider fails.
- Tested: `e2e/research-admin.js` (fresh database, no Razorpay keys) and a unit test for the switch mapping.
