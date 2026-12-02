# Turning channel research into a public product: what has to be true first

Status: the internal tool works (see media-research.md). Nothing here is public. This note lists what a public version needs.

## What can honestly be promised
- Snapshots of what YouTube shows for a keyword and country: who ranks, which tags and hashtags recur, whether small channels win, when winners posted, what is trending.
- NOT a guaranteed ranking. YouTube's results differ by viewer, place and time. The screens already say so; marketing must not claim otherwise.
- Revenue for other channels is an estimate from assumed earnings per 1,000 views, always shown as a range.

## The first hard limit: YouTube's daily allowance
A free project has 10,000 units a day. A fresh keyword exploration costs 102, so about 98 fresh explorations a day for ALL users together. Repeats are free
(results are saved for 24 hours; trending for 1 hour), so popular keywords help, but a public product needs either
- a quota extension from Google (an application and compliance audit of the product; Google decides), or
- a paid data provider.

## YouTube API terms (have a lawyer read them before launch)
- The YouTube API Services Terms and Developer Policies apply to a public product. They restrict storing and reselling API data, require showing YouTube's terms and
  Google's privacy policy to users, and limit how long non-authorised data may be kept (the service already deletes explorations after 30 days; tracked-channel history is
  longer and needs review before it is shown publicly).
- Scraping YouTube pages instead of using the API is against the terms. Do not do it.

## Other platforms are not "just add an API"
- Instagram hashtags: Meta's Graph API allows limited hashtag search (a small number of unique hashtags per week per account, app review, business accounts) and gives no search volume.
- TikTok: research access is restricted to approved researchers in some regions; commercial access is limited.
- X: paid, and expensive at scale. Google Trends: no stable official public API.
So the plan is YouTube first, then other platforms only where an official or licensed source exists.

## Not built yet for a public service
Accounts and sign-up, billing, per-user rate limits, abuse protection, a public site separate from the internal admin, terms and privacy pages, support, monitoring.

## Suggested order
1. Use it internally for a few weeks (our own channels and niches) and check whether the openings it finds are real.
2. Private beta with 10 to 20 creators on cached results; measure what they search.
3. Apply for the quota extension / choose a data provider; legal review.
4. Public launch with free and paid tiers.
