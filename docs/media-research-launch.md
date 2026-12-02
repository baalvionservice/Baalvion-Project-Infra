# Launching the public research site (research.baalvion.com)

The site is Frontend/research.baalvion.com (Next.js 15, same build as media-admin). It talks to the brand-connector-service through
`/api/research/*`, which forwards to `/api/v1/media/public/research/*`. Nothing about it needs a sign-in.

## Built and checked
- Pages: home (with a labelled real sample), keyword explorer, trending by country (30 countries, refreshed hourly), pricing with waiting lists, FAQ, about, terms, privacy, 404 and error pages.
- SEO: titles and descriptions, canonical links, sitemap, robots, structured data, share image. Search results pages are not offered to search engines.
- Security: strict content security policy, HSTS, no powered-by header, no cookies, no analytics, input validation on every request.
- Backend: per-address limits, a separate daily share of YouTube units for visitors, saved answers (24 h keywords, 1 h trending), waiting list that never reveals who is on it, saved results deleted after 30 days.
- Tested: production build, type check, unit tests, end-to-end tests with a pretend YouTube, and the whole path with real YouTube data (keyword search, trending, phone and desktop).

## Only you can do these
1. **Decide the name and address.** The default is "Baalvion Research" at research.baalvion.com. The name, prices, contact address and legal date live in `src/config/site.ts`.
2. **Set a real contact mailbox** (`SITE_CONTACT_EMAIL` at build time). It appears in the footer, terms, privacy and FAQ. Make sure the mailbox exists and is read.
3. **Have a lawyer read the terms and privacy pages.** They are written in plain English for this product but are not legal advice. They still need the company's legal name, address and governing law, and a check against the YouTube API Services Terms. Also confirm the retention statements (server logs) match what your hosting really does.
4. **Server setup** (needs your "go A" or "go B" release decision):
   - apply migrations 011, 012 and 013;
   - set `YOUTUBE_API_KEY` (use a key restricted to the server's IP, not the one used on a laptop), `RESEARCH_DAILY_QUOTA`, `RESEARCH_PUBLIC_DAILY_QUOTA` (visitors' share; 3000 of 8000 by default), `TRUST_PROXY_HOPS` to the real number of proxies in front, and `CORS_ORIGINS` if the site is not behind the same gateway;
   - build the site image with build arguments `BRAND_API_URL` (the service) and `SITE_URL` (https://research.baalvion.com), run it on port 3045, and point the domain at it with HTTPS.
5. **YouTube allowance.** A free project gives 10,000 units a day: about 98 brand-new keywords a day across all visitors; saved ones are free. Before promoting the site widely, apply for a quota extension or switch the data source. Until then, at busy times a new keyword politely asks the visitor to try later.
6. **Payments** are not built. Creator and Agency are waiting lists. Choose a payment provider before selling anything.

## After launch
- Watch `/health` on the service and the daily quota (`/api/v1/media/staff/research/status`).
- Waiting-list emails are in `brand.media_research_waitlist`.
