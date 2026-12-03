# Single-consent "Sign in with YouTube + analytics": design note (not implemented)

Status: investigated, **not built, on purpose**. Auth was not changed. Decision needed from the owner (see end).

## What exists today

| Step | Where | What it does |
|---|---|---|
| Sign in with Google | `Backend/services/identity/auth-service` (`service/oauthProviders.js`, `service/oauthLogin.js`) | Asks Google for `openid email profile`, `access_type=online`. Reads the profile, **discards Google's tokens**, and issues Baalvion's own RS256 session through the one issuer. |
| Connect YouTube | `brand-connector-service/service/googleChannels.js` | Separate Google consent for `youtube.readonly`, `yt-analytics.readonly`, `yt-analytics-monetary.readonly` with `access_type=offline`. Refresh token stored AES-256-GCM encrypted in `media_research_connections`. |

Two consents, two screens, two redirect URIs (`/auth-bff/...` and `/api/connect/google/callback`). The sign-in client id comes from the CMS vault or env of auth-service; the connect client id comes from `GOOGLE_OAUTH_CLIENT_ID` of brand-connector.

## What "single consent" would need

1. auth-service requests the YouTube scopes during login with `access_type=offline` and keeps the Google refresh token it currently throws away.
2. That token must reach brand-connector (the only service allowed to hold YouTube analytics tokens, encrypted with `RESEARCH_TOKEN_KEY`).
3. The same Google OAuth client must be the one verified by Google for the sensitive YouTube scopes.

## Why it was not built now

- **Crosses bounded contexts.** Step 2 means identity hands a long-lived Google refresh token to the ecosystem context, either through a new internal endpoint or by the browser carrying it. Both change the identity contract (CODEOWNERS review, `packages/auth-node/CONTRACT.md`), and the first makes auth-service a holder of third-party tokens it deliberately does not hold today.
- **Every Google sign-in everywhere would ask for YouTube scopes** unless the scope set is made per site. auth-service serves several properties; a per-app scope switch is a new feature in the issuer.
- **Google verification.** Sensitive YouTube scopes on the sign-in client mean the sign-in consent screen itself needs Google's verification, and users of other Baalvion sites would see an unverified-app warning until it passes. Today that risk is confined to the connect screen.
- **No second issuer, no hand-rolled JWT checks** (project rule). Either path can respect that, but it cannot be done safely as a side change from this service.

## Options, safest first

1. **Keep two steps, make the second one a single click (recommended, research-site only).** After Google sign-in, go straight to Connect YouTube and pass `login_hint=<the same Google email>` so Google skips account choice and shows only the YouTube permission screen. Needs: the user's Google email in the connect start call (from the session claims or profile) and one `login_hint` parameter in `googleChannels.authorizeUrl`. No identity change. Honest label: still two permission screens, one account choice.
2. **Incremental authorization from auth-service.** On "Sign in with YouTube", auth-service runs the login with the extra scopes and `access_type=offline`, then POSTs the refresh token to a new internal brand-connector endpoint authenticated by `INTERNAL_SERVICE_SECRET` (same pattern as `oauthCmsVault`). Real single consent. Needs identity-context review, a per-app scope switch, and Google verification of the sign-in client first.
3. **Move the connect flow into auth-service** (auth-service owns Google tokens for all apps). Largest change; not recommended.

## Verification when built

- Real Google round trip with a non-test user (blocked until Google verification).
- Token never appears in logs, URLs or API responses; stored encrypted.
- Revoking from Google's account page marks the connection broken in My channels.
- A user who signs in with Google on another Baalvion site is not asked for YouTube scopes.

## Decision needed

Pick option 1 now (small, safe) and treat option 2 as a post-verification project, or approve option 2 with identity-team review.
