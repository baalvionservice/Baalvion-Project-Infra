# Channel research (admin panel: Content, Channel research)

Tracks any public YouTube channel, builds a content map of what it covers, and finds search phrases where small
channels already win. Public data only. Needs `research.read` (see) or `research.manage` (add, check, scan).

## What is exact and what is an estimate
- Subscribers, views, uploads and video lists are what YouTube shows publicly.
- **Revenue is an estimate.** YouTube does not share other channels' earnings. The figure is public views times an assumed
  earning per 1,000 views for the niche, shown as a range. The assumptions are in `service/research.js` (`DEFAULT_RPM`) and can be
  changed without code with `RESEARCH_RPM`, for example `{"finance":{"long":[5,15],"short":[0.02,0.06]}}`. They are guesses: edit them.
- The estimate is rough at first (it uses videos posted in the last 30 days). After two checks at least 3 days apart it uses measured view growth.
- The content map comes from titles and tags only. It lists recurring topics, series and formats. It does not use transcripts and does not say why a video worked.
- Real revenue for our own channels needs the YouTube Analytics API and a re-connect with the revenue permission. Not built yet.

## Setting it up on the server
1. Apply `migrations/011_research.sql`.
2. Make a Google Cloud project **just for research**, enable "YouTube Data API v3", create an API key restricted to that API.
   Uploads (1,600 units each) and everything else in a project share one daily allowance, so do not reuse the uploader's project.
3. Set `YOUTUBE_API_KEY`. Optional: `RESEARCH_DAILY_QUOTA` (default 8000 of the 10,000 free units), `RESEARCH_AUTO=true`
   (the daily automatic check), `RESEARCH_RPM`.
4. Give people the roles: `super_admin`, `operations_head`, `creator_manager` may manage; `production_team`, `campaign_manager`, `analyst`, `auditor` may look.

## The daily allowance
Every YouTube call is counted in the database before it is made, so the service can never go past `RESEARCH_DAILY_QUOTA`.
The day resets at midnight Pacific time. A channel check costs about 3 units, a phrase scan about 105 (the search itself is 100).
The automatic check runs hourly, checks channels not seen for 20 hours, then scans the phrases scanned longest ago (phrases are rescanned after 6 days),
and keeps 500 units spare for manual use.

At the limits the screen allows (200 channels, 100 phrases) the use is about 600 + 1,800 = 2,400 units a day, so the free allowance is enough.

## When the free allowance is not enough (level 3)
Only if you want to scan thousands of phrases or hundreds of niches. Then either:
- apply to Google for a higher quota (the YouTube API Services quota extension request; approval is Google's decision and can take weeks), or
- buy data from a provider that already collects channel statistics.
Raise `RESEARCH_DAILY_QUOTA` only after Google has raised the project's allowance.
"Phrases worth scanning next" suggests new phrases from titles of small channels' winning videos at no extra cost, so the list can grow with what is working.

## Checks
`node --test test/research.test.js`, `node e2e/research.js`, `node e2e/research-job.js` (see `e2e/README.md`).
