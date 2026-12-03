# Google submission pack: OAuth verification and YouTube API Services review

Prepared 2026-12-02 for Baalvion Industries Private Limited, product Baalvion Research (research.baalvion.com).

**Read this first.** This is a preparation document written from the code as committed. It is not legal advice and it does not guarantee approval; Google decides. The privacy policy, terms and the statements below must be reviewed and signed off by a qualified lawyer before submission. Every claim here names where in the code it is true, so a reviewer can check it. Where something is not true yet, it is listed under "Must fix before submitting".

## 1. What the app is (use for the consent-screen and review forms)

Baalvion Research is a web dashboard for YouTube creators. It shows how open a keyword is to small channels, tracks the creator's own saved keywords and followed channels, and, if the creator chooses to connect their own YouTube channel, charts that channel's own daily numbers and runs rule-based findings over them. Read-only. It never posts, edits or deletes anything on YouTube.

| Field | Value |
|---|---|
| App name | Baalvion Research |
| Developer / legal entity | Baalvion Industries Private Limited |
| Home page | https://research.baalvion.com |
| Privacy policy | https://research.baalvion.com/privacy |
| Terms | https://research.baalvion.com/terms |
| Authorised domain | baalvion.com (verify ownership in Google Search Console) |
| Redirect URIs (exact) | `https://research.baalvion.com/auth-bff/...` (sign-in, set by the auth service) and `https://research.baalvion.com/api/connect/google/callback` (channel connect) |
| App type | External, production |
| Developer contact | **Needs a monitored mailbox (see section 8)** |

## 2. Scopes: request only what a live feature uses

| Scope | Sensitivity | What it is used for in the product | Where | Decision |
|---|---|---|---|---|
| `https://www.googleapis.com/auth/youtube.readonly` | Sensitive | Identify the channel the signed-in user owns (name and ID) so it can be connected and shown in the dashboard. | `service/googleChannels.js` `ownChannel` | Request |
| `https://www.googleapis.com/auth/yt-analytics.readonly` | Sensitive | Read the connected channel's daily views, watch time and subscribers gained and lost for the last 28 days; shown in the dashboard charts and used by the channel audit. | `dailyReport` | Request |
| `https://www.googleapis.com/auth/yt-analytics-monetary.readonly` | Sensitive, extra scrutiny | Show the creator's own revenue figure when YouTube provides it. Optional: the product works fully without it and shows revenue as blank. | `dailyReport` (falls back when not granted) | **Now an optional second step.** Connecting asks only for the first two scopes; this one is requested only when the person clicks "Also show my revenue". Owner decision G1 in OWNER_ACTIONS.md: keep it in the submission, or remove the step and the scope for a smaller first review. Full audit: OAUTH_SCOPE_AUDIT.md. |

Do not request any scope without a feature that uses it. Do not request write scopes.

### Paste-ready justification text (edit to match the decision above)

**youtube.readonly.** "After a creator chooses Connect YouTube, we call channels.list with mine=true to identify the channel they own, so we can label it in their dashboard and associate their analytics with it. We use no other data from this scope and never write to the channel."

**yt-analytics.readonly.** "We request daily views, estimated minutes watched, subscribers gained and subscribers lost for the creator's own channel, for the last 28 days, refreshed once a day. We show these in the creator's dashboard as charts with change against the previous period, and apply simple rules to them for a channel audit (for example, whether views are rising or falling). The creator can disconnect at any time, which revokes our access at Google and deletes the stored numbers and token."

**yt-analytics-monetary.readonly (if kept).** "If the creator allows it, we read the estimated revenue figure for their own channel and show it to them in their own dashboard. It is never estimated by us, never shown to anyone else, never sent to a third party, and the product works without it."

## 3. Limited Use compliance (Google API Services User Data Policy)

| Requirement | How we meet it | Evidence |
|---|---|---|
| Use only to provide or improve user-facing features | Data is shown only to the owner in their dashboard, reports and audit | Controllers read by `user_id`; e2e `research-idor` proves other users cannot read it |
| No transfer except to provide features, for security, or by law | One third-party transfer: the AI coach, when the user asks about their channel (28 days of views, watch time, subscriber change). Disclosed in the privacy policy. **Revenue is never sent.** | `controller/mediaResearchAiController.js` (revenue removed 2026-12-02); privacy section 4 |
| No ads, no selling | None | No ad code anywhere; privacy says so |
| No human reads except consent, security, law | Staff console shows counts and plan state, not channel numbers | `mediaResearchAdminController.js` (confirm before submitting; see 7) |
| No use to train generalised AI models | Not done by us; the AI provider is used through its API under terms that do not train on submitted data | Confirm the current provider terms before submitting and keep a dated copy |
| Secure storage | Refresh token encrypted at rest (AES via `RESEARCH_TOKEN_KEY`), tokens never logged, access token in memory only | `googleChannels.js seal/unseal`, `SECURITY_REVIEW.md` |
| User can revoke and delete | Disconnect revokes at Google and deletes the connection and its daily rows (database cascade) | `mediaResearchChannelsController.js` lines 116-117, migration 016 `ON DELETE CASCADE` |
| Prominent disclosure | Privacy page section 3 (anchor `#google`) and the My channels screen, which lists the scopes, read-only, the 28-day daily refresh, the AI-coach transfer, how to disconnect and the Limited Use statement above the Connect button, and shows per channel whether revenue is allowed | `MyChannels.tsx` (built; browser check see OAUTH_SCOPE_AUDIT.md) |

## 4. Demo video script (record in the real production-like environment, 3 to 5 minutes, unlisted on YouTube)

Show the real OAuth client ID in the URL bar of the Google consent screen.
1. Open https://research.baalvion.com, show the privacy and terms links in the footer.
2. Sign in (email, then also show "Continue with Google": name and email only).
3. Go to **My channels**. Read aloud what will be requested and why. Click **Connect YouTube**.
4. On the Google consent screen, show the app name, the exact scopes and each justification; click Allow.
5. Back in the app: show the connected channel, the dashboard charts built from daily numbers, and the channel audit.
6. Show the AI coach screen stating what is sent; ask one question about the channel.
7. Click **Disconnect**: show the confirmation, then show in Google Account permissions that access is gone and in the app that the numbers are removed.
8. Show **Download my data** and **Delete all my research data**.
Narrate in English, no cuts in the consent step, no personal data of third parties on screen.

## 5. Cloud Console checklist (owner does these; each item is verifiable)

- [ ] Project owned by a company Google account, not a personal one.
- [ ] OAuth consent screen: app name, logo (120x120), support email, home page, privacy URL, terms URL, authorised domain baalvion.com.
- [ ] Domain `baalvion.com` verified in Search Console by the same account.
- [ ] Redirect URIs exactly as in section 1, HTTPS only, no wildcards, no localhost in the production client.
- [ ] Scopes added exactly as decided in section 2 and no others.
- [ ] YouTube Data API v3 and YouTube Analytics API enabled; API key restricted by IP and API.
- [ ] Publishing status moved from Testing to In production; submit for verification with justification text, demo video URL and a test account if Google asks.
- [ ] Separate form: YouTube API Services Audit and Quota Extension, submitted from the same project once OAuth verification is under way.

## 6. YouTube API Services Developer Policies: points a reviewer will check

| Point | Status |
|---|---|
| Link to YouTube Terms of Service and Google Privacy Policy | Done: terms page, footer, privacy page |
| State no affiliation with YouTube or Google | Done: terms page |
| Do not scrape YouTube | The explorer uses the official API. The browser extension adds a panel and reads only the title the user is typing, on their machine. Describe this accurately in the review form. |
| Users can revoke access, with the link | Done: privacy section 3 links Google security settings and Google Account permissions, and states the 7-day and 30-day deletion times |
| **Stored API data must be refreshed or deleted after 30 days** | **Fixed in code 2026-12-02** (retention job, tests, privacy section 6); see 7A and `YOUTUBE_POLICY_AND_QUOTA.md`. |
| No misleading or invented metrics | Opportunity score is labelled a guide; no search volume is shown; revenue is never estimated |
| Quota use | Formulas and a 100 / 1,000 / 10,000-user table are in `YOUTUBE_POLICY_AND_QUOTA.md`. Real numbers still to come from the staging run. Note: the default quota covers well under 100 users if rank tracking is popular. |

## 7. Must fix or confirm before submitting

A. **30-day stored-data rule. Fixed in code and tested 2026-12-02; still needs deployment with `RESEARCH_AUTO=true`.** `service/researchRetention.js` deletes or masks YouTube-derived data older than 30 days (snapshots, scan lists, keyword scores, rank positions, analytics days, channel names, rank labels, stale connections), runs every 6 hours, supports a dry run, and is covered by `e2e/research-retention.js` and unit tests. Consequence: charts cover 30 days until Google approves the longer "derived metrics" statistics exception (up to 36 months), which is a separate request on the quota extension form; do not enable `RESEARCH_DERIVED_METRICS_APPROVED` before written approval. See `DATA_RETENTION.md`.

B. **Mailboxes.** The privacy page uses `SITE_CONTACT_EMAIL`, which currently defaults to `careers@baalvion.com`. That is not a privacy or developer-contact address. Create monitored mailboxes (for example privacy@ and support@baalvion.com), set `SITE_CONTACT_EMAIL`, `SITE_SUPPORT_EMAIL` and, for India, `SITE_GRIEVANCE_EMAIL` at build time. The grievance officer's name and details should be published as the law requires; the lawyer must confirm the exact wording.

C. **In-app connect screen.** Done 2026-12-02: the My channels page states the scopes, that it is read-only, the daily refresh, the AI-coach transfer and how to disconnect before the Connect button. Re-check it in the production-like environment while recording the demo video.

D. **Staff access.** The staff health and admin code only counts connections (and sync failures); it does not read a creator's daily numbers. Re-check the staff console screens in a browser before submitting.

E. **Payment-record retention.** The policy now says payment records are kept as long as the law requires, without a number. The lawyer should confirm the period and the account-closure process.

F. **Privacy policy changes made 2026-12-02.** The old policy said we do not read a YouTube channel and that the service does not ask users to sign in to Google. Both were untrue for the current product and have been replaced. Do not submit with the old text. Re-read the new text against the code once more after any feature change.

G. **Security assessment (CASA).** Researched 2026-12-02 in `CASA_ASSESSMENT.md`. Our three YouTube scopes are expected to be **sensitive**, not restricted, so Google verification should not require a CASA assessment; Google decides, and Cloud Console shows each scope's class when you add it (owner step in `OWNER_ACTIONS.md`). If any scope shows as restricted, budget an annual lab assessment (2 to 6 weeks; quoted fees about $500 to $4,500, unverified). Our `SECURITY_REVIEW.md` is internal evidence, not an assessment.

H. **Security items.** OAuth `state` is now bound to the browser by a short-lived HttpOnly cookie and signed with a key separate from the token-encryption key (done and tested against a stand-in Google; see OAUTH_SCOPE_AUDIT.md). Still open: production CSP without `unsafe-inline`, zod 4 migration. A real Google round trip is still needed to confirm the cookie survives Google's redirect in production (it is `SameSite=Lax`, which browsers send on this top-level redirect).

I. **Real-service test.** Prepared, not yet run: `scripts/google-live-check.cjs` (login, token exchange, channels.list, analytics report, revoke, PASS/FAIL per step) and the step list in OWNER_ACTIONS.md section G4. It needs a Google OAuth client and a test account that owns a channel. Run the full browser flow on staging with a test channel, and record it; the demo video is made from that run.

## 8. Items only the owner can supply

Monitored mailboxes (privacy, support, grievance), company registered address and officer details for the policy and terms, a 120x120 logo, Search Console access to baalvion.com, the decision on the monetary scope, the decision in 7A, a recorded demo video, a company Google account for the Cloud project, and a lawyer sign-off recorded with the date.

## 9. Submission order

1. Fix 7A to 7F and set the mailboxes, deploy to staging.
2. Real-service test on staging (7I) and record the demo video.
3. Lawyer review of privacy, terms and this pack; record sign-off.
4. Submit OAuth verification with the justification text and video.
5. Submit the YouTube API quota extension form.
6. Respond to Google's questions promptly; keep the product unchanged in scope during review.
