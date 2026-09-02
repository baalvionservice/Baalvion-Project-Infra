# Connecting the first real licensed dataset

The ingestion engine is complete and tested against synthetic data. **No real external dataset
has been imported.** This is the gate that must be cleared before one is.

The engine is built to fail closed: a provider grants nothing until an administrator records
each permission explicitly, and every licence flag defaults to `false` in the database. Nothing
below is enforced by good intentions — each step maps to a check the system actually performs.

---

## Before anything technical: the licence

These are legal questions, not engineering ones. Answer them from the licence text itself, not
from the fact that a file is downloadable. **Data being publicly available is not permission to
use it.**

| # | Question | Where the answer is recorded |
|---|----------|------------------------------|
| 1 | Is the provider and its dataset identified unambiguously? | `directory_providers.provider_key`, `name` |
| 2 | Does the licence permit **commercial** use? | `can_import`, `can_store` |
| 3 | Does it permit **public display** of the records? | `can_display`, `can_public_serve` |
| 4 | Does it permit **search-engine indexing** of that display? | `can_index` |
| 5 | Is attribution required, and in exactly what wording? | `attribution_required`, `attribution_text` |
| 6 | Are there **retention limits** (how long may we keep it)? | `notes` + retention policy below |
| 7 | Is the licence **geographically scoped**? | batch `scope_country_id` / `scope_region_id` |
| 8 | Are specific **fields restricted** (e.g. email may be stored but not shown)? | `field_mapping` — omit restricted fields |
| 9 | What are the **update/redistribution** terms? | `update_strategy`, `notes` |
| 10 | Who verified the above, and when? | `license_verified_by`, `license_verified_at` |

> Do **not** proceed while any answer is "probably" or "it doesn't say". A licence that is
> silent on public display is not a licence to publish.

---

## Configuration (no code changes)

Adding a provider is data entry. There is no `if (provider === 'x')` anywhere in the pipeline.

1. **Create the provider** — `POST /admin/directory/providers`
   Every permission defaults to `false`. You are granting them one at a time, deliberately.

2. **Record the licence** — `POST /admin/directory/providers/:key/license`
   Requires `licenseName` and `confirmVerified: true`. This writes `license_verified_by/at`,
   which is the attributable record that a human read the terms.

3. **Map the fields** — the provider's `field_mapping`.
   Omit any field the licence restricts. A field that is never mapped is never stored.

4. **Map the categories** — `POST /admin/directory/category-mappings/:id/map`.
   Unmapped values go to the review queue rather than inventing canonical categories.

5. **Add geography aliases** for the provider's spellings, if any.
   Unknown places go to review. The importer will **never** create a city.

---

## Validation (before any bulk write)

6. **Pre-flight** — `POST /admin/directory/imports/:id/preflight`
   Verifies provider, licence, adapter, source readability, checksum, mappings, geography and
   database. Records the source checksum so the run is reproducible.
   *Do not continue while any BLOCKING check fails.*

7. **Dry run** — `POST /admin/directory/imports/:id/dry-run`
   Processes a sample through the real pipeline and writes nothing. Read the output properly:

   - `validPct` below ~90% → the field mapping is probably wrong, not the data.
   - `geographyResolvedPct` low → geography aliases are missing.
   - `categoryMappedPct` low → category mappings are missing.
   - `duplicateCandidates` high → this dataset overlaps one you already have.
   - `licenseBlocked` > 0 → the licence flags do not match the intent.
   - `publishablePct` is the honest estimate of what this dataset is actually worth.

   The sample is the **head of the file**, not a random sample. A file sorted by region gives
   a skewed geography picture — take a second sample from further in if that matters.

8. **Fix and repeat.** Both steps are read-only and cost seconds. This is the cheap moment.

---

## The import

9. **Start small.** Import a geographically scoped subset first (`scopeCountryId`), review the
   result, and only then run the full dataset.

10. **Run it.** Records land as **drafts**. An import never publishes itself — that is
    deliberate and is asserted by a test.

11. **Review** the geography, category and duplicate queues.

12. **Publish** only what you have looked at. `quality_flags.publishable` marks the records
    that cleared the quality bar, so activation is a query rather than a re-import.

---

## Retention and ongoing obligations

- `raw_payload` on `directory_business_sources` holds the provider's original record. If the
  licence restricts retention, purge it on a schedule — the canonical projection does not
  depend on it once the source's `field_values` are stored.
- **Licence changes are not retroactive to the data.** Narrowing `can_index` later takes effect
  on the next render and the next sitemap build, because indexability is evaluated at request
  time and not frozen at import time. `config_snapshot` records what the run was permitted to
  do at the time, which is what makes an audit possible.
- Disabling a provider stops new imports. It does **not** delete data, and does not unpublish
  existing businesses — removal is a separate, deliberate act.

---

## What the engine will not do for you

Stated plainly, because these are the failure modes that damage a directory permanently:

- It will not invent geography. Unknown cities go to review, always.
- It will not merge uncertain duplicates. Medium confidence creates a review candidate and two
  records; a false merge is worse than a duplicate.
- It will not publish unlicensed data, whatever a run requests.
- It will not overwrite a verified owner's corrections with provider data.
- It will not tell you a dataset is good. The quality score is explainable and deterministic,
  and it measures what is *present*, not whether it is *true*.
