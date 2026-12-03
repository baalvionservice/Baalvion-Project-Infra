# OAuth scope and flow audit (Baalvion Research)

Audited 2026-12-02 against the code as it stands after the changes listed at the end. Everything here is from reading and testing the code against a stand-in Google. **No real Google round trip has been run** (no credentials here); `scripts/google-live-check.cjs` is prepared for that.

## 1. Every place we talk to Google as the user

| # | Flow | Code | Scopes | Token kept? |
|---|---|---|---|---|
| A | **Channel connection** (this audit's main subject) | `service/googleChannels.js`, `controller/mediaResearchChannelsController.js` | see table 2 | Yes: refresh token, encrypted (AES-256-GCM), until the user disconnects |
| B | **Sign in with Google** (name and email) | Auth service (`Backend/services/identity`), not this service | `openid email profile` | No Google tokens kept (found in the earlier review of the auth service) |
| C | **Media-portal channel ownership check** (older, for the brand-connector creator portal, not research.baalvion.com) | `service/youtube.js`, `mediaPortalController.js`, `mediaYoutubeController.js` | `youtube.readonly` | No: access token used once, revoked at once, only the channel ID is kept |

Flow C uses its own client settings (`GOOGLE_CLIENT_ID`, `GOOGLE_REDIRECT_URI`, `MEDIA_STATE_SECRET`) and `access_type=online`. If both flows share one Google Cloud project, the consent screen and the verification cover both, so list both redirect URIs and keep the description accurate for both. Flow C was not changed.

## 2. Scopes of flow A: requested versus used

| Scope | Requested when | Feature that uses it | Code path | Works without it? |
|---|---|---|---|---|
| `youtube.readonly` | Always at connect | Identify the channel the person owns (id and title) so it can be labelled and linked | `ownChannel` (`channels.list?mine=true`) | **No.** Without it we cannot learn which channel the analytics belong to. |
| `yt-analytics.readonly` | Always at connect | Daily views, watch minutes, subscribers gained and lost, last 28 days, refreshed daily: dashboard charts, projects KPIs, channel audit, reports, AI coach (see 4) | `dailyReport`, `syncOne`, `syncDue` | **No.** It is the point of connecting. The callback refuses a grant without it (`error=no_analytics`) and revokes that grant. |
| `yt-analytics-monetary.readonly` | **Only** after the person chooses "Also show my revenue" | Show the person's own revenue and revenue per 1,000 views | `dailyReport` (`estimatedRevenue`), `totals` | **Yes.** Everything else works; revenue stays blank (null), never estimated. |

No write scope is requested anywhere. No scope is requested that no live feature uses.

## 3. Request parameters

| Parameter | Value | Why |
|---|---|---|
| `access_type` | `offline` | Needed for the daily refresh without the person present |
| `prompt` | `consent` | Guarantees Google issues a refresh token every time and shows the scopes again |
| `include_granted_scopes` | `false` (was `true`) | So a base connect never silently carries an earlier revenue grant; reconnecting without revenue really drops it |
| `state` | signed, 10 minutes, bound to user, browser nonce and mode | see 5 |
| `redirect_uri` | `RESEARCH_SITE_URL + /api/connect/google/callback` (override `RESEARCH_CONNECT_REDIRECT_URI`) | Must match the Cloud Console list exactly |

## 4. Where Google data goes

| Destination | What | Condition |
|---|---|---|
| Our database | Refresh token (encrypted), channel id and title, scopes granted, daily rows (views, minutes, subscribers gained/lost, revenue if allowed) | Until disconnect or erase |
| AI provider (Anthropic) | Last 28 days of views, watch minutes and net subscribers, plus saved keywords | Only when the person picks a channel in the AI coach and asks. **Revenue is not sent** (removed 2026-12-02). No email or name. |
| Shared links, staff screens | None. Share links show a reduced view; staff health code counts connections only | |

## 5. Findings and what was done

| # | Finding | Status |
|---|---|---|
| 1 | Revenue scope was requested for everyone at connect. | **Fixed.** Connect asks for two scopes. Revenue is a separate step ("Also show my revenue") that requests the third. Declining it leaves the channel connected without revenue and says so. |
| 2 | OAuth `state` proved the user but not the browser (login CSRF: an attacker could make a victim's browser finish the attacker's flow, or the reverse). | **Fixed.** The state contains the hash of a random nonce, and the same nonce is set as a 10-minute, HttpOnly, SameSite=Lax cookie limited to `/api/connect` (Secure on https) when the flow starts. The callback accepts the state only with the matching cookie, and clears it. Tests: other browser, no cookie, wrong cookie, expired, altered mode, replay of a state with another user's cookie. |
| 3 | One key (`RESEARCH_TOKEN_KEY`) both signed the state and encrypted tokens. | **Fixed.** The state is signed with a key derived from it by HKDF (or `RESEARCH_STATE_KEY` if set). The encryption key is unchanged, so tokens already stored still decrypt (unit test with a token sealed the old way). |
| 4 | Over-limit connect happened after the code exchange without revoking the new grant. | **Fixed.** The limit is checked after the channel is known (an existing channel may be upgraded at the limit) and the unused grant is revoked. A grant without the analytics scope is also revoked. |
| 5 | Callback used a state-bound user but the cookie nonce is not stored server-side, so a nonce is "single use" only because the browser clears it. | Accepted. Google's authorization code is itself single use, and the state expires in 10 minutes. |
| 6 | Real Google round trip never run. | **Open, needs credentials.** `scripts/google-live-check.cjs` is ready (see OWNER_ACTIONS.md). |
| 7 | The consent screen (our page) did not list the scopes before the Connect button. | **Fixed** on My channels: scopes, read-only, 28-day daily refresh, AI-coach transfer, how to disconnect, Limited Use statement, and a per-channel line showing whether revenue is allowed. |
| 8 | Retention: public-channel snapshots are never purged, relevant to YouTube's 30-day stored-data rule. | **Open, product decision.** See GOOGLE_SUBMISSION_PACK.md 7A. |

## 6. Tests

- `e2e/research-connect.js` (stand-in Google): base scopes only, cookie flags, other-browser and expired refusals, revenue step accepted and declined, upgrade of the same channel at the limit, token encrypted, disconnect revokes and deletes.
- `test/googleState.test.js`: state binding, expiry, tamper, separate signing key, legacy token decryption, cookie attributes.
- `scripts/google-live-check.cjs` was exercised against a stand-in Google only. **Not run against real Google.**
