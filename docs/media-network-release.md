# Release: Baalvion Media Network creator management

Branch `feat/media-network-name` (PR #901). Covers the admin panel name, creator management at scale,
54 currencies, regional staff teams and announcements. Follow `deploy/baalvion-media/README.md`
("Releasing a change"); this page lists what is specific to this release.

## What changes for people

| Who | Change |
|---|---|
| Staff (admin panel) | Name "Baalvion Media Network"; Creators filters for country, regional team, relationship and "only creators I manage"; each creator's local time, language and payout currency; new screens **Regional teams** and **Announcements**; currency pickers list 54 currencies |
| Creators (media.baalvion.com/studio) | Country, time zone, language and payout currency chosen from lists; earnings totals per currency; announcements on the home tab; a switch for announcement emails |
| Everyone | Old `/dashboard/creator` links open `/studio` |

Releasing `main` also ships the creator media kit (PR #902, migration 032) if the server does
not have it yet: creators list their platforms, audience and rates, and brands can choose from them.

## Services to release

| Service | Why |
|---|---|
| `brand-connector-service` (media API) | New endpoints, rules and migrations |
| `media-admin.baalvion.com` | New screens and filters |
| `media.baalvion.com` | Studio changes and the `/dashboard/creator` redirect |

Release the API first, then the two websites. The websites only call endpoints this release adds,
so an old website keeps working against the new API during the switch.

## Database

Back up the `brand` schema, then confirm which migrations the server already has:

```sql
SELECT to_regclass('brand.media_research_access') IS NOT NULL AS has_031,
       EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'brand'
               AND table_name = 'media_creators' AND column_name = 'platforms') AS has_032,
       to_regclass('brand.media_teams') IS NOT NULL AS has_034;
```

`has_031` must be true before going on. Then apply, as a database owner, only the ones still
missing, in this order (032 is the creator media kit from PR #902, already on `main`):

```bash
M=Backend/services/ecosystem/brand-connector-service/migrations
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f $M/032_media_creator_kit.sql   # skip if has_032
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f $M/033_creator_scale.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f $M/034_teams_announcements.sql
```

- 032 is not safe to run twice: skip it when `has_032` is true.
- 033 runs `CREATE EXTENSION IF NOT EXISTS pg_trgm` (needs an owner, or a managed database that
  allows it) and builds indexes. With a small `media_creators` table this takes seconds. If the
  table already holds hundreds of thousands of rows, create each index separately with
  `CREATE INDEX CONCURRENTLY` instead (see the comment in the file).
- 033 and 034 are safe to run twice. Rollback: the matching `.down.sql` files, newest first.
- Existing data is untouched: new columns are empty or default, and every currency recorded
  before (INR, USD, EUR, GBP) keeps two decimals.

## Settings (optional)

| Variable | Default | Meaning |
|---|---|---|
| `MEDIA_EMAIL_BATCH` | 20 | Emails sent per round |
| `MEDIA_EMAIL_INTERVAL_MS` | 30000 | Time between rounds |
| `MEDIA_SITE_URL` | `https://media.baalvion.com` | Link in the announcement email footer |

The defaults send about 2,400 emails an hour. Raise them only to what the email provider allows
(for Amazon SES, the account's maximum send rate) before emailing a large announcement.
Email is still only sent when `MEDIA_EMAIL_SENDING=on`.

## Checks after release

1. API health is green; admin panel shows "Baalvion Media Network".
2. Creators screen: Country and Regional team filters load; "Download these results" works.
3. Regional teams: create a test team, add a member, change countries, delete it.
4. Announcements: one person writes a draft; the same person sees "another person must approve";
   a second person checks the audience and sends. Cancel any test drafts.
5. Studio (as a test creator): profile saves country, time zone, language and payout currency;
   Earnings tab shows totals; the announcement appears on the home tab.
6. Revenue and payouts: the currency pickers list all currencies.

## Not in this release

- Interface languages other than English (the screens are built so they can be added later).
- Three-decimal currencies (KWD, BHD, OMR, JOD, TND).
- Restricting staff to their own region's creators (teams are filters today, not access limits).
