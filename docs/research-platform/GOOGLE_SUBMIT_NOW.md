# Baalvion Research: send to Google

Updated 16 December 2026. Follow in order. Background and evidence: `GOOGLE_SUBMISSION_PACK.md` and `YOUTUBE_POLICY_AND_QUOTA.md`.
Google decides whether to approve; nothing here guarantees it.

## Before you submit

- [x] The automatic 30-day deletion job is switched on (`RESEARCH_RETENTION=on`, live 16 December 2026).
- [ ] `support@baalvion.com` is a mailbox somebody reads. Google writes there.
- [ ] Your test account opens the dashboard and the channel audit.
- [x] Revenue: left out of the first review. The button was removed from the site on 16 December 2026. Do not add the monetary permission.

## 1. Prove you own the domain

1. Open https://search.google.com/search-console with the same Google account that owns the project.
2. Add property, choose **Domain**, enter `baalvion.com`.
3. Add the TXT record Google shows in Cloudflare DNS, then click **Verify**.

## 2. Check Branding (project `baalvion-research`)

| Field | Value |
|---|---|
| App name | Baalvion Research |
| Support email | the address already selected |
| Home page | https://research.baalvion.com |
| Privacy policy | https://research.baalvion.com/privacy |
| Terms | https://research.baalvion.com/terms |
| Authorised domain | baalvion.com |
| Logo | square, 120 x 120 |

## 3. Data Access: the permissions to list

- `https://www.googleapis.com/auth/youtube.readonly`
- `https://www.googleapis.com/auth/yt-analytics.readonly`
- Do not add the monetary (revenue) permission.

### Paste: why you need each one

**youtube.readonly**

> After a creator chooses Connect YouTube, we call channels.list with mine=true to identify the channel they own, so we can label it in their dashboard and associate their analytics with it. We use no other data from this scope and never write to the channel.

**yt-analytics.readonly**

> We request daily views, estimated minutes watched, subscribers gained and subscribers lost for the creator's own channel, for the last 28 days, refreshed once a day. We show these in the creator's dashboard as charts with change against the previous period, and apply simple rules to them for a channel audit (for example, whether views are rising or falling). The creator can disconnect at any time, which revokes our access at Google and deletes the stored numbers and token.

## 4. Record the demo video

3 to 5 minutes, English, uploaded to YouTube as **Unlisted**. Do not show other people's personal data.

1. Open https://research.baalvion.com. Show the Privacy and Terms links at the bottom.
2. Click **Continue with Google** and sign in.
3. Open **My channels**. Read aloud what will be requested. Click **Connect YouTube**.
4. On Google's permission screen, keep the address bar visible (it shows your client ID) and show each permission. Do not cut this part. Click **Continue**.
5. Show the connected channel, the charts and the channel audit.
6. Click **Disconnect**. Then open https://myaccount.google.com/permissions and show that access is gone.
7. Show **Download my data** and the delete button.

Your channel is already connected: disconnect it first, so the video shows connecting from the start.

## 5. Submit the review

Google Auth Platform → **Verification Center** → submit, with the texts above and the video link.

## 6. Ask for more searches

Form: https://support.google.com/youtube/contact/yt_api_form (same project).

**What does your API client do?**

> Baalvion Research (https://research.baalvion.com) is a web application for YouTube creators, offered worldwide. A creator types a keyword and picks a country, and sees how the current top results perform (views, channel sizes, titles and tags), what is trending, and which public channels they choose to follow. Signed-in creators can save keywords, follow rank positions and, if they connect their own channel through Google sign-in, see that channel's own analytics. Scores and estimates are calculated by us and labelled as our estimates.

**How do you use YouTube API Services?**

> search.list finds the current results for a keyword. videos.list and channels.list read public statistics for those results. channels.list and playlistItems.list take a daily snapshot of public channels a user follows. videos.list reads each country's most popular list once an hour (111 countries), which builds our trending pages. A scheduled scan checks a fixed list of topics with search.list (about 24 searches a day). For a creator's own connected channel, with their consent, we read analytics through the YouTube Analytics API. Results are cached and shared between users so the same question is not asked twice.

**Why do you need more quota?**

> The default allows 100 searches a day for all users together. Each fresh keyword check and each followed keyword in daily rank tracking needs one search. We estimate about 1,400 search.list calls a day at 1,000 registered users: about 1,050 for rank tracking, 300 for new keyword checks and about 24 for the scheduled topic scan. We already reuse cached results, share one search between users who follow the same keyword, limit searches per visitor and per plan, and stop before the daily limit.

**Quota requested:** `search.list` 1,500 calls a day. Other methods: the default 10,000 units covers us today (the hourly trending lists use about 2,700). Ask for 20,000 if the form asks for headroom.

**Data handling**

> YouTube data is refreshed or deleted within 30 days by an automatic job. Users can disconnect their channel at any time; we revoke access and delete its data straight away. Our privacy policy links the Google Privacy Policy and our terms link the YouTube Terms of Service. We use one Google Cloud project.

The 1,000-user figures are estimates, not measurements. Say so if Google asks.

## 6b. Ask to keep statistics longer (same form)

In Section 5 of the form, choose **Analytics & Reporting**, then paste:

> We ask to store statistical metrics only (views, likes, comment counts, subscriber counts, and for a creator's own connected channel watch time and subscribers gained and lost) for up to 36 months, so a creator can compare their channel and the channels they follow over time. Titles, channel names, descriptions and tags are still refreshed or deleted within 30 days. If a creator disconnects, their data is deleted straight away.

Keep statistics at 30 days until Google says yes in writing.

## After Google approves

1. Raise the search limit setting to the number Google grants.
2. Switch on the **Continue with YouTube** button.
3. Only if the 36-month request is approved: set `RESEARCH_DERIVED_METRICS_APPROVED=true`.
