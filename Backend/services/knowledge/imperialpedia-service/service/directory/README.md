# Global Business Directory — module guide

Directory code for `imperialpedia-service`. Everything here is namespaced so it never mixes
with the article / glossary system that shares this service and Postgres schema.

## Boundaries

| Concern | Location |
| --- | --- |
| Tables | `imperialpedia.directory_*` (all prefixed) |
| Migrations | `migrations/20260007..20260010-*` |
| Models | `models/directory_*.js`, registered as `db.Directory*` |
| Services | `service/directory/*.js` (this folder) |
| Controller | `controller/directoryController.js` |
| Routes | `routes/directoryRoutes.js`, mounted at `/directory` |
| Validation | `validators/directorySchemas.js` (zod) |
| Reference data | `scripts/seed-directory.js` |

The article tables (`articles`, `entities`, `glossary_*`) are untouched by every file above.

## Data model

```
directory_countries
  └── directory_regions          (state / province / emirate / prefecture — free-form `type`)
        └── directory_cities     (region_id nullable: city-states have no middle level)
              └── directory_localities

directory_categories             (self-referencing, unlimited depth, materialised `path`)

directory_businesses
  ├── directory_business_categories      (M:N pivot, exactly one is_primary per business)
  └── directory_business_slug_history    (retired slugs -> 301, never reused)

directory_import_batches
  └── directory_import_records           (per-row outcome + verbatim raw payload)
directory_duplicate_candidates           (human review queue)
```

### Why these choices

- **UUID primary keys**, never exposed in public URLs — those are built from slugs.
- **Business slugs are unique per city**, not globally. The public URL always carries the
  city, so `joes-pizza` stays clean in a hundred cities instead of racing for a `-2` suffix.
  Enforced by a functional unique index over `COALESCE(city_id, <nil uuid>)`.
- **Denormalised `business_count`** on every location and category. `COUNT(*)` over a
  100M-row table per page render is not viable; the rollups are refreshed by a worker.
- **Partial index on `status = 'active'`** so the hot listing index stays a fraction of the
  table.
- **Narrow `directory_businesses`.** Hours, images, social links, services, attributes,
  contacts, reviews and claims each get their own table when built. At this row count every
  added column is a real storage and cache-locality cost.

## Services

| File | Responsibility |
| --- | --- |
| `normalizationService.js` | Pure helpers: `slugify`, name/phone normalisation, domain extraction, completeness score. No I/O — cheap to call per row inside a chunked import. |
| `slugService.js` | Unique slug generation, collision suffixes, rename-with-history, retired-slug resolution. |
| `categoryService.js` | Tree maintenance: `path`/`depth`, ancestors, subtree ids. |
| `businessService.js` | The only write path. Guarantees derived columns never drift from their source data. |
| `directoryQueryService.js` | Read side: URL resolution, paginated listings, breadcrumbs. |
| `indexabilityService.js` | **The single source of truth for whether a URL may be indexed.** |
| `duplicateDetectionService.js` | Weighted-signal scoring and confidence banding. |
| `importService.js` | The one canonical pipeline. Chunked, resumable, idempotent. |
| `providerRegistryService.js` | Provider lookup, import gating, licence permissions. |
| `conflictResolutionService.js` | Deterministic canonical projection across providers. |
| `sitemapService.js` | Sitemap index + typed paginated child sitemaps. |

## Rules that must not be broken

1. **Never `findAll` without a limit on a public path.** Every listing is paginated and
   `perPage` is capped at 100 in both the zod schema and `paginationFor`.
2. **Indexability is decided in one place.** `indexabilityService` is called by both the page
   renderer and the sitemap generator. If they ever disagree, that is the bug.
3. **A published slug is never silently rewritten.** Renames go through
   `renameBusinessSlug`, which records the old slug so the URL 301s instead of 404ing.
4. **Uncertain duplicates are never auto-merged.** Below `AUTO_MERGE_THRESHOLD` a pair lands
   in `directory_duplicate_candidates` for a human. A wrong merge destroys a real listing.
5. **No fabricated data, anywhere.** The seeder ships geography and categories only.
   Businesses enter solely through the import pipeline from licensed or first-party data.
   Structured data emits only fields the record actually holds — no invented ratings,
   reviews, prices or opening hours.
6. **New listings start as `draft`.** Nothing reaches a public listing or a sitemap until it
   is explicitly activated, so an import cannot publish itself.

## Providers

A provider is a ROW in `directory_providers`, never code. It carries the field mapping,
category mapping, adapter options, identity field, update strategy, priority and licence
permissions. Adding provider #100 is an admin action; the importer does not change.

There must be no `if (provider === 'provider_a')` anywhere outside
`providerRegistryService.js`. Provider-specific behaviour belongs in the row, or — when a
provider genuinely speaks a different protocol — in its own adapter class.

**Identity is `(provider_id, external_id)`**, held on `directory_business_sources`. Provider A's
"12345" and Provider B's "12345" are different things; an external id alone is not an identity.

**A business is a projection of its sources.** Several providers may describe one real
business. `conflictResolutionService` picks each canonical field by provider priority, then
source freshness, then a stable id tiebreak — so the result never depends on which import ran
last, and every provider's original values survive on its own source row. Changing a
provider's priority re-projects without re-importing.

**Licence permissions default to FALSE.** `can_import`, `can_store`, `can_display`,
`can_public_serve`, `can_index` are each granted only by an explicit admin action. A provider
we may store but not index yields a business that exists internally and is excluded from both
the page's robots directive and the sitemap, by the same service.

**Disabling a provider stops new imports and deletes nothing.** The provider FK on
`directory_business_sources` is `ON DELETE RESTRICT` precisely so a provider cannot be removed
out from under the businesses that depend on it; the admin endpoint reports how many
businesses would be left without any source.

## Import pipeline

```
licensed source file  (DIRECTORY_IMPORT_SOURCE_DIR, path-checked)
        v  adapters/  (csv | ndjson | json | api, streaming, provider field mapping)
normalized record
        v  validateRecord
        v  locationResolverService   -> ambiguous/unknown => directory_location_reviews
        v  categoryMappingService    -> unmapped          => directory_category_mappings
        v  businessService           (per-record transaction)
directory_business_sources  (provider_id, external_id)  -- provenance preserved
        v  conflictResolutionService (priority -> canonical projection)
directory_businesses (status: draft)
        v  duplicateDetectionService -> medium => candidate row, high => flagged duplicate
        v  indexabilityService       (must be activated AND complete AND categorised)
sitemapService
```

`importService.runBatch(db, batchId)` is the one entry point; the BullMQ worker, an admin
retry and the tests all call it.

**Queue.** `directory-import`. A job payload is `{ importBatchId }` and nothing else — the
source path and column mapping live on the batch row, so Redis never carries dataset content
and a retry cannot replay stale configuration. Job id is `batch-<uuid>` (BullMQ rejects `:`
in custom ids). Chunking happens *inside* one job, so a million rows is one job, not a
million.

**Batch states.** `pending -> queued -> processing -> completed | completed_with_errors |
cancelled | failed`, with `cancelling` in between when a cancel is requested.

**Cancellation is cooperative.** The admin endpoint sets `cancel_requested`; the worker
checks it between chunks. The in-flight record's transaction always commits — work already
done stays done, and `last_processed_offset` lets the batch resume later.

**Idempotency, two levels.** Batch: unique `idempotency_key`, and a completed batch re-run is
a no-op. Row: unique `(source_provider, source_reference)`, so a second import updates rather
than duplicating.

**Rules the pipeline will not break**
- Imported businesses are created as `draft`. An import can never publish itself.
- An ambiguous location becomes a review row; it never becomes a business.
- The importer never creates a category. Unmapped values are recorded for a human.
- One bad row fails alone — each record has its own transaction.
- One-city safety mode rejects anything resolving outside the chosen city.

## Operations

```bash
npm run migrate                  # applies 20260007..20260010
node scripts/seed-directory.js   # idempotent reference data (countries/regions/cities/categories)
node --test test/directory/*.test.js       # integration suites self-skip without Postgres/Redis
npm run worker:import                     # BullMQ consumer for the import queue
```

Environment: `REDIS_HOST`/`REDIS_PORT` (or `REDIS_URL`), `DIRECTORY_IMPORT_SOURCE_DIR`
(the only directory import files may be read from), `DIRECTORY_IMPORT_CHUNK_SIZE`,
`DIRECTORY_IMPORT_CONCURRENCY`, `DIRECTORY_IMPORT_MAX_ATTEMPTS`.

## Adding OpenSearch later

`searchService.js` is a driver registry. Add a class exposing
`search(query, options) -> { results, total, page, perPage, driver }`, register it, and set
`DIRECTORY_SEARCH_DRIVER`. No controller, route or view changes. PostgreSQL stays the source
of truth; any search cluster is an index over it, never the system of record.

## SEO, indexability and crawl architecture

One decision, three consumers. `indexabilityService.js` is the only place that decides whether
a directory URL may be indexed; the page renderer, the sitemap generator and the API payload
all read the same object, so a URL can never be noindex on the page and present in the sitemap.

```
                       indexabilityService
                                |
              +-----------------+-----------------+
              |                 |                 |
        HTML meta robots     sitemap          API / frontend
```

The decision is `{ indexable, reason, robots, canonicalUrl }`. `reason` is a machine-readable
code (`QUALIFIED_BUSINESS`, `THIN_CONTENT`, `UNLICENSED`, `NOT_PUBLICLY_SERVABLE`, `NOINDEX`,
`DUPLICATE_UNDER_REVIEW`, `NON_CANONICAL_QUERY`, ...), so "why is this page not indexed?" is a
groupable answer rather than prose.

The rule exists in three shapes for three callers, all in `indexabilityService.js` so they
cannot drift: `forListing()` for a page, `listingRowQualifies()` for a stored row, and
`listingSitemapWhere()` as SQL for the shard query. The sitemap re-checks every row it selects
against the predicate; a disagreement drops the URL rather than shipping a contradiction.

| Concern | Where |
| --- | --- |
| Indexability decision | `indexabilityService.js` |
| Canonical URLs, query-parameter policy | `canonicalService.js` |
| Sharded sitemap index + shards | `sitemapService.js` |
| `business_count` rollups, sitemap `lastmod` | `statsService.js` |
| Curated internal linking | `internalLinkService.js` |
| Article cross-links | `relatedContentService.js` |

**Licence before quality.** A business page is gated on the provider licence first and
unconditionally: `canIndex` can never override `canPublicServe`. Content we may not serve
publicly gets no page at all (404) — not a noindex page. Content we may serve but not index
gets a real page that is noindex and absent from the sitemap. `permissionsForBusiness()`
distinguishes first-party listings (no provider, ours to publish) from a row claiming an
external source whose licence we cannot resolve (grants nothing).

**One URL per business.** A business belongs to several categories and the router resolves it
under any of them. `canonicalService.businessSegments()` picks the primary category
deterministically, and the controller 301s every other variant — the duplicate never exists
rather than being papered over with a canonical tag.

**Query parameters.** `page` is the only canonical parameter. Any sort/filter/distance/
tracking parameter makes the URL a *view* of a page rather than a page: noindex, canonical
back to the clean URL. Page 2+ canonicalises to itself, never to page 1.

**Thresholds are configurable** (`DIRECTORY_MIN_BUSINESSES_FOR_INDEX`,
`DIRECTORY_MIN_BUSINESSES_WITHOUT_COPY`, `DIRECTORY_MIN_BUSINESS_COMPLETENESS`). A page with
its own editorial copy qualifies at the lower bar; one with nothing but a short list is held
to the higher one. Location + category combinations with zero listings are not rendered at
all — that is what stops the location x category grid from existing.

**Sitemaps** are a sharded index (`/sitemap/index`, `/sitemap/{type}/{page}`), 25,000 URLs per
shard, read in 1,000-row chunks so peak memory is a chunk rather than a shard. Shards and the
index are cached for `DIRECTORY_SITEMAP_CACHE_SECONDS`; publishing a listing and completing an
import both invalidate. `lastmod` comes from `listings_changed_at`, written only when the
listings behind a page actually change — a no-op rollup pass moves no timestamp.

Environment: `DIRECTORY_SITE_URL`, `DIRECTORY_BASE_PATH`, `DIRECTORY_SITEMAP_CACHE_SECONDS`,
and the three threshold variables above. All in `config/directoryConfig.js`, kept out of
`appConfig.js` so the pure SEO rules load without service credentials.

Admin: `POST /admin/directory/seo/rollups` recomputes the rollups and clears the sitemap cache
for data changes that do not go through the importer.

## Business profiles, ownership and data precedence

### Profile detail

Hours, images, services, attributes and contacts hang off the **canonical business**, never
off a provider source row — a source row is one provider's historical statement; profile
detail is what the public page renders and must survive that provider being re-prioritised or
withdrawn. Every row carries `source_layer` (`provider` | `owner` | `admin`) so "who said
this" is answerable per row.

| Concern | Where |
| --- | --- |
| Profile DTO, bounded loading | `profileService.js` |
| Hours (unknown vs closed vs open) | `hoursService.js` |
| Image URL safety, gallery order | `imageService.js` |
| Typed attributes | `attributeService.js` |
| Claim lifecycle | `claimService.js` |
| Owner edits | `ownerEditService.js` |
| Audit trail | `auditService.js` |
| Targeted cache purge | `cacheInvalidationService.js` |

**Hours never infer.** Three states stay distinct end to end: no rows = *unknown* (rendered
"Not published"), an `is_closed` row = *closed*, intervals = *open*. Rendering "Closed" for a
day we were simply never told about is the most consequential thing a listing can get wrong,
because a visitor acts on it. Structured data omits unknown days entirely.

**Attributes** use a definition table plus typed value columns — not a wall of nullable
columns (a migration per attribute) and not a JSON blob (unqueryable, untyped). Adding
`outdoor_seating` is an INSERT into `directory_attribute_definitions`.

**Images** are host-allow-listed before storage. This is not general caution: the frontend
ships a strict CSP whose `img-src` names a few origins, so an image on any other host is
blocked by the browser and renders as a broken box. SVG is refused — it is an executable
document, not a photograph.

### Data precedence

```
0. verified owner override   (directory_business_field_overrides, is_active)
1. provider priority         (admin-configured)
2. source freshness          (last_seen_at, within a tier)
3. source id                 (stable tiebreak)
```

An owner edit is **not** an UPDATE on `directory_businesses`. It writes an override row and
re-projects. Three properties follow, and all three are requirements:

* provider data is never overwritten, so it cannot be lost;
* revoking a claim **deactivates** the overrides and re-projects — the provider value returns
  because it never left. There is no restore procedure that could be incomplete;
* every canonical field keeps an explainable origin in `directory_businesses.field_provenance`
  (`GET /admin/directory/businesses/:id/provenance`).

Override rows are deactivated, never deleted, so what an owner asserted outlives their claim.

### Claims

`pending -> approved | rejected | cancelled`, plus `revoked` from approved. **Nothing
self-approves.** The security property: the directory publishes each listing's name, phone,
address and website, so none of those can be evidence of owning it. A claim records an intent
plus a verification method; only a challenge the claimant could not have read off the page —
or a human reviewer — moves it forward. Completing a code does *not* approve a claim; it is a
precondition for review.

Challenges are stored as a **sha256 hash** and cleared on use, so a leak of the table cannot
complete a pending verification. No documents, codes or identity papers are stored.
`verification_reference` holds a masked pointer only.

"Claimed" and "Verified" are separate facts. `verification_status = 'verified'` is set **only**
by an approved claim review — a provider supplying rich data never implies platform
verification, and revocation clears it.

Authorization is by **approved claim, resolved server-side from the token's `sub`**. No request
field participates. Owner-editable fields are an allow-list (`OWNER_EDITABLE_FIELDS`); the zod
schema is `.strict()`, so an unknown key is a 400 rather than a silent drop.

### Caching

`request -> CDN -> Next (cached render) -> directory API -> Postgres`

There is deliberately **no `generateStaticParams`** for businesses: enumerating tens of
millions of pages is a build that never finishes. Pages render on demand and stay warm via
`revalidate`. Invalidation is targeted — `cacheInvalidationService` maps one business to the
specific paths that can display it (its profile, its city/region/country, and every
location+category page including **category ancestors**, since listing queries include the
subtree) and posts them to the existing `/api/revalidate` webhook with `scope: "directory"`.
That scope stops a listing edit from purging the article homepage and article sitemap.

The sitemap cache is dropped **only** when indexability could have changed (status, licence,
duplicate, completeness) — not for a description edit.

Env: `DIRECTORY_REVALIDATE_URL`, `REVALIDATE_SECRET`, `DIRECTORY_IMAGE_ALLOWED_HOSTS`.

## Bulk ingestion engine

Built to progress from a thousand records to a hundred million without redesign. The properties
that make that possible are structural, not tuning:

| Property | How |
| --- | --- |
| Bounded memory | Adapters are async generators over `createReadStream`; nothing holds the dataset |
| Bounded transactions | One transaction per CHUNK, one SAVEPOINT per record |
| Resumable | Checkpoint written only after a chunk commits |
| Idempotent | `(provider_id, external_id)` identity + content-hash short-circuit |
| Backpressure | `await flushChunk()` inside the read loop — the reader cannot outrun the writer |
| Safe by default | Imports never publish themselves |

```
API → import batch → queue → worker (lease) → adapter (stream)
    → validate → normalise → geography → category → identity → licence → quality
    → chunk transaction (savepoint per record) → checkpoint → statistics
```

| Concern | Where |
| --- | --- |
| The pipeline | `importService.js` |
| Pre-flight validation | `importPreflightService.js` |
| Dry run | `importDryRunService.js` |
| Worker coordination | `importLeaseService.js` |
| Explainable quality | `qualityService.js` |
| Verified geography aliases | `geographyAliasService.js` |
| Connecting a real dataset | `LICENSED_DATASET_CHECKLIST.md` |

**Lifecycle.** `pending → validating → ready → queued → processing → completed`, with
`pausing/paused` (resumable), `cancelled`, `needs_review` and `failed`. State is durable on the
batch row; nothing depends on a process variable, so a restarted worker knows exactly where the
last one stopped.

**Worker leases, not locks.** A lock held by an OOM-killed worker is held forever. A lease
expires, so the same crash self-heals: another worker claims the batch and resumes from the
committed checkpoint. The claim is one conditional UPDATE — two workers racing both run it and
exactly one sees a row count of 1.

**Pre-flight and dry run are the point.** A bad field mapping caught in pre-flight costs a
second; caught after four million rows it costs four million wrong records. The dry run reports
what *would* happen — valid %, geography resolution, category mapping, duplicate candidates,
licence and quality outcomes — and writes nothing. Its sample is the head of the file, which is
stated in the output rather than implied.

**Geography is never invented.** Unknown places go to the review queue. A reviewer's approval
creates an alias in `directory_geography_aliases`, and every later import resolves it
automatically. There is no code path by which the importer can create a city, because fuzzy
auto-creation is how a directory ends up with three cities named after one place.

**Quality is explainable, never an "AI score".** Weighted named signals summing to 100, plus
BLOCKERS that override the score entirely (unlicensed, not publicly servable, low-confidence
geography, unresolved duplicate). The reasons are stored on the row, so "why is this not
published?" is a lookup rather than a re-derivation.

**Owner data survives a refresh.** The projection order is owner override → provider priority →
freshness → stable tiebreak, so a provider update writes its own source row and loses the
canonical field to the owner. Asserted directly by a test.

### Measured performance

Isolated single-worker run against local Postgres, 200-record profile:

| | queries/record | records/sec |
| --- | --- | --- |
| Before | 24.1 | ~32 |
| After | **10.2** | **~94** |

Four measured optimisations, in order of value: chunk transactions instead of per-record;
skipping the geography re-validation the resolver already performed; skipping the projection
for a brand-new single-source business; and a plain INSERT for import records on a first pass.
Each was chosen from a statement-shape profile, not from intuition.

**Honest limitation:** ~10 queries per record is a per-record round-trip cost. At 100M records
that is the wall, and the fix is batched multi-row INSERT/UPSERT — a different write path that
must preserve provenance, slug uniqueness and duplicate detection. The architecture accommodates
it (chunks are already the unit of work); it is not built yet.

Tuning: `DIRECTORY_IMPORT_CHUNK_SIZE`, `DIRECTORY_IMPORT_CONCURRENCY`,
`DIRECTORY_IMPORT_MAX_ATTEMPTS`, `DIRECTORY_IMPORT_LEASE_TTL_MS`, `DIRECTORY_DRYRUN_SAMPLE`.

## Not built yet (deliberately)

Reviews, claiming, payments, subscriptions, business hours, images, and a business-owner
dashboard. The schema and service boundaries leave room for each; none is needed for the
first working directory.
