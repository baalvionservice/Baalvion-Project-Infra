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
Every YouTube call is counted in the database before it is made. Searches have their own allowance (`RESEARCH_DAILY_SEARCHES`,
default 100) and all other reads count in units (`RESEARCH_DAILY_QUOTA`). The day resets at midnight Pacific time. A channel check
costs about 3 units; a phrase scan costs one search and a few units.
The automatic check runs hourly, checks channels not seen for 20 hours, then scans the phrases scanned longest ago (phrases are rescanned after 6 days),
and keeps 500 units and 5 searches spare for manual use.

At the limits the screen allows (200 channels, 100 phrases) the use is about 700 units and 17 searches a day, so the free allowance is enough
for the staff tools. Customers' searches and rank tracking share the same searches.

## When the free allowance is not enough (level 3)
Only if you want to scan thousands of phrases or hundreds of niches. Then either:
- apply to Google for a higher quota (the YouTube API Services quota extension request; approval is Google's decision and can take weeks), or
- buy data from a provider that already collects channel statistics.
Raise `RESEARCH_DAILY_QUOTA` or `RESEARCH_DAILY_SEARCHES` only after Google has raised that allowance for the project.
"Phrases worth scanning next" suggests new phrases from titles of small channels' winning videos at no extra cost, so the list can grow with what is working.

## AI features and their settings
These are off until a key is set on the server (`deploy/baalvion-media/.env`).

- **Writing and review (Anthropic):** `RESEARCH_ANTHROPIC_API_KEY`. Optional `RESEARCH_AI_MODEL`, `RESEARCH_AI_EFFORT`, `RESEARCH_AI_PRICE_IN`/`OUT`.
- **Who gets pictures:** paying members only (a running paid plan or one-time pass). The Free plan and free days from a trial, referral or coupon are offered the plans instead.
  On /thumbnails, "Make my thumbnail" does it in one press: a background for the title, the title on top, the checks, and (with the Anthropic key) suggestions.
- **Selling price:** in ai.baalvion.com, Admin -> Models sets the credits one picture costs ("credit override"); `RESEARCH_IMAGE_CREDITS` is what it costs a Research member.
- **Thumbnail pictures (Baalvion AI):** `RESEARCH_IMAGE_API_KEY`, a Baalvion API key with the "generate" permission. The service calls
  `http://ai-service:3112` on the private network. Optional `RESEARCH_IMAGE_MODEL` (default `flux-schnell`), `RESEARCH_IMAGE_CREDITS`
  (research credits per picture, default 3), `RESEARCH_IMAGE_COST_USD`.

Before pictures work, in ai.baalvion.com: set the fal.ai key (Admin -> Providers), allow fal for the **developer API** with the written basis,
mark the model's licence permitted and verified (Admin -> Models), create the account and API key that pay for the pictures, and give that
account credits. The terms notes in `Backend/services/ecosystem/ai-service/PROVIDER_INTEGRATION_STATUS.md` apply: allowing the developer
API opens it to every Baalvion AI API customer, not only to Research.

## Niche verdict and a video's usual views

Every new keyword result carries an Enter now, Wait or Avoid verdict with six checks written out beside it (enough videos, small channels already winning, not a fluke, not owned by giants, room in the middle, opportunity score). It reads this search's results, up to 50 videos, not a full index, and says so. With fewer than 15 long videos it gives no verdict. Results saved before this existed show no verdict.

With `RESEARCH_BASELINE` on (the default in the compose file), each of the top 10 results is also compared with the median views of the same channel's other recent uploads of the same kind (long or short, at least 5 of them). That costs about 2 YouTube units per channel, roughly 20 per fresh search, from the same daily allowance; if the allowance runs out the search still completes without the comparison. Views an hour is always shown and costs nothing.

## 20 video ideas, publishing heatmap and the 30-day plan

- **20 ideas** (`POST /ai/ideas`): exactly twenty complete, unique ideas from a real search, or a 502 and no charge.
- **Weekly heatmap**: when the winning videos of a search were published, by day and hour, long videos and Shorts kept apart. Under 8 winners it is not drawn. It describes the past and never predicts.
- **30-day plan** (`POST /ai/plan30`, `GET /workspaces/:id/plan30`): the keyword, country, posts per week (1-7), kind and first day. The dates are fixed in code (`plan30Dates`), the AI only writes one idea for each date, and the plan is saved as ordinary planner items (status idea, five-step checklist, tags `plan30` and `plan30:<first day>`). It needs edit rights in the workspace and room under the plan's planner-item limit, both checked before any AI credit is spent. A short or duplicate answer is refused and not charged. Progress counts items marked Published in the planner; nothing is uploaded to YouTube.

## Title and thumbnail analyzer, Shorts research and the long-form view

- **Title and thumbnail** (`/analyzer`): the title checks (length, keyword position, capitals, repeated words, long words, marks) and the picture checks (size, shape, format, weight, brightness, contrast) run in the browser; the picture never leaves the device unless the person presses the AI button. `POST /ai/title-check` gives five ratings (clarity, curiosity, emotional appeal, readability, relevance), three rewrites, and, when a keyword is given, counts taken from a real search (median title length, share with a number, a question, the keyword). A missing rating or fewer than two rewrites is refused and not charged. Nothing predicts clicks.
- **Shorts research** (`GET /public/research/shorts`, page `/shorts`): its own search with YouTube's under-4-minutes filter, kept to videos of 3 minutes or less, saved separately (kind `shorts`, 24 hours) and costing the same as a keyword search. It has no Opportunity Score, because that score is tuned on long videos. Under 10 Shorts no opening is claimed.
- **Long-form research** (page `/long-form`): the keyword explorer's saved answer with every Shorts row and tile removed; no extra YouTube cost.

## 12-month trends (paid data)

- `POST /me/research/trends` `{keywords (1-5), region, language, only_saved}`: Google Trends for YouTube, bought from DataForSEO (about one US cent a request). Values are relative interest 0 to 100 on one shared scale, never search volume. Each keyword gets 52 weekly points and a direction (rising / declining / steady / unclear): the last 8 full weeks against the 8 before, 25% and 5 points apart, and "unclear" for too few weeks, gaps or very low interest.
- Spending controls: paid plans only; a saved copy (kind `trend`, 7 days, `RESEARCH_TRENDS_DAYS`) is always read first and shared by everyone; `only_saved` never buys; one buyer at a time per keyword set (advisory lock), so two people pressing together buy once; `RESEARCH_TRENDS_PER_USER_DAY` (15) and `RESEARCH_TRENDS_SITE_DAY` (100) fresh purchases a day; never retried; a failed or empty answer is not saved. The page only buys when the person presses the button.
- Server settings: `DATAFORSEO_LOGIN` and `DATAFORSEO_PASSWORD` (the API login and API password, not the account password). Without them the feature says "not connected". Country to location codes: `data/trendLocations.json` (from DataForSEO's free locations list).

## Short clips
The page /clips cuts clips in the browser. The video file is never uploaded and there is no server or provider setting for cutting.
It records while the part plays, so a clip takes as long as it runs and the tab has to stay in front. The output is MP4 where the
browser can record it, otherwise WebM. "Find moments with AI" needs the Anthropic key above; it sends only the text and times of the
captions file the person chooses (about the first hour of speech at most). It does not fetch videos or captions from YouTube.

## One-time payments with PayU and Cashfree (India, rupees)
One payment buys one month or one year. Nothing renews. Razorpay subscriptions are unchanged. Off until switched on.

How it works: Research asks the central payment service to create the charge, the buyer pays on the gateway's page, and the plan changes
only when the payment service reports that charge as captured, for the same amount and order reference. Coming back to the site proves
nothing by itself. Unfinished orders from the last 3 days are checked again every 10 minutes.

To switch it on:
1. Apply `migrations/038_research_pass_orders.sql`.
2. The central payment service (`app-payments`, compose profile `payments`) must be running and reachable from the research service
   on the private network. `INTERNAL_SERVICE_SECRET` must be the same in both.
3. In admin.baalvion.com, site "research", Integrations & Keys: add the PayU and/or Cashfree keys with mode **live**. In any other mode
   the payment service only pretends, and Research refuses to send anyone to pay. For Cashfree set the base URL to
   `https://api.cashfree.com`. To try PayU test credentials, keep mode live and set `RESEARCH_PAYU_URL=https://test.payu.in/_payment`.
4. In the PayU dashboard add the webhook `https://api.baalvion.com/v1/gateway/webhooks/payu?site=research`. The Cashfree notification
   address is sent with each order.
5. In the server .env set `RESEARCH_PASS_PROVIDERS=payu,cashfree` (or one of them). Plans need a rupee price.
6. Make one small real payment with each gateway and check that the plan turns on.

Staff have to handle by hand:
- A refund made in the PayU or Cashfree dashboard does not remove the plan.
- An order marked `review` was paid while another plan was already running. It is in the table `media_research_pass_orders` and in the
  service log; refund it or apply it. The admin screens have no list of these yet.

## Checks
`node --test test/research.test.js`, `node e2e/research.js`, `node e2e/research-job.js` (see `e2e/README.md`).
