# YouTube API policy, stored-data rules and quota

Prepared 2026-12-02. **How the sources were read:** the text below was gathered on 2026-12-02 through web-search excerpts of Google's own pages, not by opening each page in full. Treat each rule as "found, needs a human read of the cited page before submission", and record the date you checked. Not legal advice.

## 1. Sources

| Topic | URL |
|---|---|
| Developer Policies (main) | https://developers.google.com/youtube/terms/developer-policies |
| Developer Policies guide ("Complying with…") | https://developers.google.com/youtube/terms/developer-policies-guide |
| Derived metrics and data storage | https://developers.google.com/youtube/terms/derived-metrics-policy |
| Terms of Service revision history | https://developers.google.com/youtube/terms/revision-history |
| Quota and compliance audits | https://developers.google.com/youtube/data/guides/quota_and_compliance_audits |
| Audit and Quota Extension Form | https://support.google.com/youtube/contact/yt_api_form |
| Required minimum functionality | https://developers.google.com/youtube/terms/required-minimum-functionality |

## 2. Rules that matter to us, and where we stand

| # | Rule (as found 2026-12-02) | Our status |
|---|---|---|
| 1 | **Authorized data** (the creator's own data through OAuth) may be stored only as long as the consent needs it and **no longer than 30 calendar days**, then it must be refreshed or deleted. | Fixed in code: `service/researchRetention.js` deletes analytics days older than the window (default 30). |
| 2 | **Non-authorized (public) data** may be stored temporarily, in limited amounts, **for no more than 30 days**; subscriber counts are named as an example. | Fixed in code: snapshots, scan lists, cached searches, channel names and rank labels are deleted, stripped or masked after 30 days. |
| 3 | **Exception for statistics (derived metrics):** a developer whose use case is approved ("Section 5: Use Cases, API Integration, and Feature Implementation" then "Analytics & Reporting" on the quota extension form) may store **statistical metrics (views, likes, subscriber counts, comment counts) for up to 36 calendar months**. Titles, creator names, descriptions and comment text still follow the 30-day rule. Added to the policy 4 May 2026, clarified 1 June 2026. | **Not approved yet.** The code supports it behind `RESEARCH_DERIVED_METRICS_APPROVED=true`, which must stay off until Google approves. |
| 4 | **Revocation inside our app:** revoke the token programmatically at once and delete the related authorized data as soon as possible, **within 7 days**. | Done: Disconnect revokes at Google and deletes immediately (`mediaResearchChannelsController.js`). Privacy page says "straight away, and in any case within 7 days". |
| 5 | **Revocation in Google's security settings:** delete within **30 days** of the revocation; developers must periodically re-check tokens and delete data for users whose tokens can no longer be refreshed. | Done: the retention job deletes any connection that has not synced for 30 days (revoking best-effort first). |
| 6 | **User asks us to delete their data:** the policy page and the guide disagree (7 vs 30 days) per the excerpts we saw. | We plan to the stricter 7 days. Privacy page says 7 days. **Ambiguity: confirm on the live pages.** |
| 7 | **Privacy policy must** be prominent; say the app uses YouTube API Services; link Google's Privacy Policy; say what user data is accessed, stored and used; tell users they can revoke through Google's security settings page. | Done in `privacy/page.tsx`: the sentence, the link, the data lists, and the security-settings link `https://security.google.com/settings/security/permissions`. |
| 8 | **Terms:** users must agree to the YouTube Terms of Service. | Done: terms page links https://www.youtube.com/t/terms. |
| 9 | Do not split work across projects or create several apps to get around quota. | We use one project. Keep it that way. |
| 10 | Quota above the default needs a **compliance audit** via the Audit and Quota Extension Form; extra quota may be used only for the approved use case. | Not started. See section 5. |
| 11 | From **1 June 2026**, calls to `search.list` and `videos.insert` are charged to their own quota buckets (per the audits page and revision history excerpts). Done in code (see 5a): searches are counted in their own daily allowance. Confirm the project's real numbers on the Quotas page in Cloud Console. |

## 3. What changed in the product because of this

- Stored YouTube text (titles, tags, channel names, rank labels) never outlives 30 days without a refresh. Channel names and rank labels are now refreshed whenever the daily job or a rank check sees the item.
- Charts show at most 30 days of keyword scores, rank positions and analytics until Google approves the statistics exception; the pages say so and hide longer ranges (`retention_days` in the tracking and dashboard responses).
- The retention job runs every 6 hours when `RESEARCH_AUTO=true`. Production **must** run with `RESEARCH_AUTO=true`, otherwise nothing refreshes or trims the data. It supports `RESEARCH_RETENTION_DRY_RUN=true` (counts, deletes nothing), `RESEARCH_RETENTION_DAYS` (1 to 30), `RESEARCH_RETENTION_BATCH`, `RESEARCH_DERIVED_METRICS_APPROVED` and `RESEARCH_STATS_RETENTION_DAYS` (up to 1095).
- The creator can download their own CSV of keywords and channels from Reports: data they export is theirs, not API storage by us.

## 4. Quota model (from the code)

Two separate daily allowances (`service/research.js`): each `search.list` call is one search (`RESEARCH_DAILY_SEARCHES`, default 100; public share `RESEARCH_PUBLIC_DAILY_SEARCHES`, default 60), and every other call is 1 unit (`RESEARCH_DAILY_QUOTA`, default 8,000; public share `RESEARCH_PUBLIC_DAILY_QUOTA`, default 3,000; Google gives 10,000). **The table and formula below were worked out under the old model of 100 units per search; divide a search figure by 100 to get searches.**

| Feature | Calls | Units | Shared between users? |
|---|---|---|---|
| Keyword explorer, fresh check | `search.list` + `videos.list` + `channels.list` | **102** | Yes within the cache window (`CACHE_HOURS`); repeat questions cost 0 |
| Tracked channel snapshot (daily) | `channels.list` + `playlistItems.list` + `videos.list` (50 videos in one call) | **3 per channel per day** | Yes: one snapshot serves every user tracking that channel |
| Rank tracking (daily) | one `search.list` per distinct keyword + country + language | **100 per distinct keyword per day** | Yes: users following the same keyword share one search |
| Staff niche scans | `search.list` + `videos.list` + `channels.list` | 102 per phrase, each phrase every 6 days; at most 100 phrases | n/a (staff) |
| Trending | `videos.list` | 1 | n/a |
| Channel connect | `channels.list` with `mine=true` | 1 | n/a |
| Connected-channel analytics sync | YouTube **Analytics** API, 1 to 2 reports per channel per day | Not counted in Data API units; **the Analytics API has its own quota. Read it in Cloud Console; we have not verified the default.** | n/a |

### Formula

For N registered users, with the assumptions below, daily Data API units are:

`explorer = N × a × f × 102`
`tracking = N × t × u × 3`
`rank = N × r × k × 100`
`niche scans ≤ 1,700`  (100 phrases × 102 ÷ 6 days)

Assumptions (illustrative, not measured; replace with real numbers after the 3-day staging run): active share a = 30%; fresh explorer checks per active user per day f = 1 (after cache); tracked channels per user t = 3 with unique-channel factor u = 0.6; rank follows per user r = 1.5 on average with distinct-keyword factor k = 0.7.

| Registered users | Explorer | Tracking | Rank tracking | Niche scans | **Total units/day** | vs default 10,000 |
|---|---|---|---|---|---|---|
| 100 | 3,060 | 540 | 10,500 | 1,700 | **15,800** | 1.6× over |
| 1,000 | 30,600 | 5,400 | 105,000 | 1,700 | **142,700** | 14× over |
| 10,000 | 306,000 | 54,000 | 1,050,000 | 1,700 | **1,411,700** | 141× over |

**Reading the table:** rank tracking dominates (about 74% of units). Even at 100 users the default quota is not enough if rank tracking is used. Levers if Google grants less than requested: check rank every 2 or 3 days instead of daily, lower the Free plan's rank follows (3), cap distinct keywords per day, or serve rank from the cached explorer search. Each lever is a code or plan change, not a compliance risk.

## 5. Audit and Quota Extension Form: what it asks (as found) and our answers

The form covers organisation identity and contacts, business model and per-project quota details; incomplete forms are delayed; for web apps, evidence is at least 720p and includes the browser address bar; quota for `search.list` must be requested separately from other endpoints; each project needs its own justification.

| Form item | Our answer / what is needed |
|---|---|
| Organisation, contacts | Baalvion Industries Private Limited. **Owner supplies** the legal contact and a monitored mailbox. |
| Business model | Subscription (Free, Creator, Agency) via Razorpay; creators pay for tools. No advertising. |
| Use case | Analytics & Reporting for creators, plus keyword research on public data. If you want the 36-month statistics exception, choose "Analytics & Reporting" (Section 5) and state the statistics stored: views, watch time, subscribers gained and lost, keyword scores, rank positions. |
| Data accessed and storage | Section 2 table and `DATA_RETENTION.md`. |
| Quota requested, other endpoints | At 1,000 registered users, non-search calls (snapshots, the videos and channels calls inside an explorer check) are about 6,100 units a day. Take final figures from the staging run. |
| Quota requested, `search.list` (separate line) | At 1,000 users before levers: rank tracking about 105,000, explorer searches about 30,000, staff scans about 1,700, so roughly 137,000 units a day. Show the levers in section 4 that reduce it. |
| Evidence | Screencast of the product using the API, address bar visible, 720p or better. **Owner records** (see `OWNER_ACTIONS.md`). |

### 5a. Paste-ready answers (global launch, prepared 2026-12-04)

**Checked 2026-12-04** on https://developers.google.com/youtube/v3/determine_quota_cost: a project gets 100 `search.list` calls and 100 `videos.insert` calls a day in their own buckets, plus 10,000 units a day for all other methods. This settles the ambiguity in rule 11. Our budgeter counts the two separately. **When Google grants more, raise `RESEARCH_DAILY_SEARCHES` (and the public share) to the granted number, not before.**

**What does your API client do?**
> Baalvion Research (https://research.baalvion.com) is a web application for YouTube creators, offered worldwide. A creator types a keyword and picks a country, and sees how the current top results perform (views, channel sizes, titles and tags), what is trending, and which public channels they choose to follow. Signed-in creators can save keywords, follow rank positions and, if they connect their own channel through Google sign-in, see that channel's own analytics. Scores and estimates are calculated by us and labelled as our estimates.

**How do you use YouTube API Services?**
> search.list finds the current results for a keyword. videos.list and channels.list read public statistics for those results. channels.list and playlistItems.list take a daily snapshot of public channels a user follows. videos.list lists trending videos. For a creator's own connected channel, with their consent, we read analytics through the YouTube Analytics API. Results are cached and shared between users so the same question is not asked twice.

**Why do you need more quota?**
> The default allows 100 searches a day for all users together. Each fresh keyword check and each followed keyword in daily rank tracking needs one search. We estimate about 1,400 search.list calls a day at 1,000 registered users: about 1,050 for rank tracking, 300 for new keyword checks and fewer than 20 for scheduled research. We already reuse cached results, share one search between users who follow the same keyword, limit searches per visitor and per plan, and stop before the daily limit.

**Quota requested**
- `search.list`: **1,500 calls a day** (sized for 1,000 registered users).
- All other methods: about 6,100 units a day at that size, which the default 10,000 covers. Ask for 20,000 only if the form asks for headroom.

**Data handling**
> YouTube data is refreshed or deleted within 30 days by an automatic job. Users can disconnect their channel at any time; we revoke access and delete its data straight away. Our privacy policy links the Google Privacy Policy and our terms link the YouTube Terms of Service. We use one Google Cloud project.

The estimates rest on the assumptions in section 4, which are not measured. Say so if asked, and replace them with real figures when you have them. Confirm `RESEARCH_AUTO=true` in production before saying the 30-day job runs automatically. Do not claim anything the screencast cannot show.

## 6. What only the owner can do

See `OWNER_ACTIONS.md`: the form itself, the screencast, the legal contact, the staging run for real figures, and the decision to apply for the 36-month statistics exception.
