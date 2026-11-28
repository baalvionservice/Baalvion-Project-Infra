# People, Countries and Organisations pages

**Work in progress. Not published.** Do not merge this branch into `main` and do not
put it on a live server. Publishing waits for AdSense approval and the owner's go-ahead.

## See it on your computer

Needs Git, Node 26 and pnpm 9.15.0 (`npm install -g pnpm@9.15.0`). No database needed.

```bash
git clone git@github.com:baalvionservice/Baalvion-Project-Infra.git
cd Baalvion-Project-Infra
git switch feat/imperialpedia-people-knowledge-layer
pnpm install --frozen-lockfile
pnpm exec turbo run build --filter='imperialpedia-web^...'

cd Frontend/Imperialpedia-main
printf 'NEXT_PUBLIC_SITE_URL=http://localhost:3029\nNEXT_PUBLIC_CMS_PUBLIC_URL=https://api.baalvion.com/api/v1/public\n' > .env.local
pnpm run dev
```

Open <http://localhost:3029/people>. The first visit to each page is slow.

- Pages: `/people`, `/countries`, `/organizations`.
- `/directory` shows an error unless its separate backend is running.
- Without the `turbo run build` line every page shows "Can't resolve @baalvion/illustrations".

## Where things are (inside `Frontend/Imperialpedia-main`)

| What | Where |
|---|---|
| Person records | `src/data/people/` |
| Countries | `src/data/countries/` |
| Organisations | `src/data/organizations.json` |
| How person records are combined | `src/lib/data/people.ts` |
| Page layouts | `src/app/people/`, `src/app/countries/`, `src/app/organizations/` |

## India (the model being built)

- `src/data/people/india-leaders.json`: 95 starter profiles marked `reviewStatus: "unreviewed"`.
  They are hidden from search and left out of the sitemap, and the page says so.
  To publish one: verify every fact against an official source, write the biography,
  then remove `reviewStatus`.
- `src/data/countries/curated.json`: India's latest readings and charts. Entered by hand,
  so they go stale; update the figure, its period, its source link and `checked`.
- `src/data/countries/index-companies.json`: the NIFTY 50 list. Check the exchange's terms
  before publishing and update it when membership changes.
- Open checks: the Air Force chief (sources disagreed), and the photos of
  Himanta Biswa Sarma and Suvendu Adhikari, which were cropped from group pictures.

## Company pages and draft biographies

- `src/data/company-profiles.json` drives `/companies/<slug>`. Every figure must come from the
  company's own filing or the regulator's data, with the link. All pages are `noindex`.
  Figures change every quarter. Only slugs in this file are served; other `/companies`
  addresses stay `410`.
- `src/data/people-biographies.json`: draft biographies that are **not editor-written**.
  Check every fact against an official source and rewrite in your own words before
  publishing. A page with a draft is held out of search. Have a lawyer read anything about
  court cases.

## Weekly check for outdated leaders

```bash
node scripts/audit-country-leaders.mjs
```

It rewrites `src/data/countries/audit-flags.json`, which the country and person pages apply,
and `audit-report.csv` for editors. `hide` rows are already hidden; `check` rows are still
shown and need a person to confirm them. It adds no one, so a new office holder has to be
added by hand. It misses departures that Wikidata has not recorded: a clean run does not
mean every page is correct.

## Editing a person

**Do not hand-edit the generated files** (`generated.json`, `ministers.json`,
`parliament.json` and the others). The `scripts/ingest-*.mjs` scripts overwrite them.

Instead, give the person their own file. `narendra-modi.json` is the only one so far
and is the model:

1. Copy the person's record into `src/data/people/<slug>.json`.
2. Check every fact against a reliable source and record the sources.
3. Set `lastVerified` to today's date.
4. In `src/lib/data/people.ts`, import the file and add it to `CURATED`.
5. Run `node scripts/audit-knowledge-layer.mjs`. It must report `PASS`.

A curated record always overrides the generated one with the same slug.

## Working together

1. Agree who takes which person or country, so two people don't edit the same one.
2. Branch from this branch, not from `main`:
   ```bash
   git switch feat/imperialpedia-people-knowledge-layer
   git pull
   git switch -c people/<your-name>-<topic>
   ```
3. Commit, push, and open a pull request **into
   `feat/imperialpedia-people-knowledge-layer`** (change the base branch, which
   defaults to `main`).

## Rules

- Never invent a fact, date, quote or position. If it can't be sourced, leave it out.
- Write in your own words. No copying from other sites.
- Use only photos whose licence allows it, and keep the credit.
- Take extra care with politicians and living people.
- Never commit `.env` files, passwords or keys.

## Known gaps

- Almost all records are generated from public sources and have not been read by a person.
- Information was last verified in early September 2026; offices may have changed.
- This branch is far behind `main` and uses the old folder name. Moving it into the
  current app is a separate job before launch.
