'use strict';

// Registers the Overture Maps Foundation "Places" provider and its category mappings.
//
//   node scripts/providers/seed-overture-places.js
//
// Idempotent — safe to re-run. Creates no business data; it only configures the provider so
// an import can be run against it.
//
// WHY THIS PROVIDER
//
// Overture Places is, at the time of writing, the only large-scale POI source found that both
// (a) GRANTS a licence rather than reserving rights, and (b) actually carries the fields a
// directory needs. Measured on a 500-record Chicago sample:
//
//                          Overture      Chicago city licence register
//   phone                    89.9%                 0%   (not in the dataset)
//   website                  75.1%                 0%
//   geography resolved       99.6%              87.6%
//   publishable              98.8%                 0%   (licence blocked)
//
// Municipal licence registers are a good VERIFICATION layer — government-backed proof that a
// business exists at an address — but they are not a directory: no phone, no website, no
// hours, and terms that reserve rights rather than granting them.
//
// LICENCE (verified 2026-09-03 against https://docs.overturemaps.org/attribution/)
//
//   CDLA Permissive 2.0 — Meta, Microsoft, PinMeTo, Krick, RenderSEO, DAC, BrightQuery
//   Apache 2.0          — Foursquare ("Copyright 2024 Foursquare Labs, Inc. All rights reserved")
//   CC0 1.0             — AllThePlaces
//
// No share-alike obligation on the Places theme. ODbL applies to OTHER Overture themes
// (Base, Buildings, Divisions, Transportation) and NOT to Places — which is the distinction
// that makes this usable for a commercial directory where raw OpenStreetMap would not be.
//
// Re-verify before each release: Overture's per-record `sources.license` is authoritative,
// and the mix of contributing datasets changes between releases.

const path = require('node:path');
const db = require('../../models');
const { normalizePlaceName } = require('../../service/directory/normalizationService');
const providerRegistry = require('../../service/directory/providerRegistryService');

const PROVIDER_KEY = 'overture-places';

// Attribution is a LICENCE OBLIGATION, not a courtesy: Apache 2.0 requires preserving the
// Foursquare notice, and CDLA requires attribution. Rendered on every page carrying this data.
const ATTRIBUTION = 'Place data © Overture Maps Foundation. Includes data from Foursquare '
    + '(Copyright 2024 Foursquare Labs, Inc. All rights reserved) licensed under Apache 2.0, '
    + 'and other contributors under CDLA Permissive 2.0.';

// Overture's `basic_category` -> our canonical category slug. EXPLICIT, never inferred:
// an unmapped value goes to the review queue rather than inventing a canonical category.
//
// Deliberately incomplete. Civic and landmark types (park, historic_site, government_office,
// place_of_worship) are left unmapped because this is a BUSINESS directory — they are not
// businesses, and mapping them would pad the counts with things nobody is searching a
// business directory for.
const CATEGORY_MAP = require('./overture-category-map.json');

async function seed({ releaseVersion = null, verifiedBy = null } = {}) {
    const config = {
        provider_key: PROVIDER_KEY,
        name: 'Overture Maps Foundation — Places',
        source_type: 'csv',
        adapter: 'csv',
        enabled: true,
        // Above a municipal register: Overture carries contact detail, and on a field conflict
        // the richer, more current source should win. Below a verified owner, always.
        priority: 70,
        identity_field: 'external_id',
        // Overture publishes full releases, so a record's absence from a newer release is
        // meaningful — but it FLAGS rather than deletes (see reconcileSnapshot).
        update_strategy: 'snapshot',

        can_import: true,
        can_store: true,
        can_display: true,
        can_public_serve: true,
        can_index: true,
        attribution_required: true,
        attribution_text: ATTRIBUTION,
        license_name: 'CDLA Permissive 2.0 / Apache 2.0 / CC0 1.0 (per source record)',
        license_url: 'https://docs.overturemaps.org/attribution/',
        ...(releaseVersion ? { license_version: releaseVersion } : {}),
        // Set only when a human has actually read the terms. Left untouched otherwise, so the
        // pre-flight "never explicitly verified" warning keeps firing until someone does.
        ...(verifiedBy ? { license_verified_by: verifiedBy, license_verified_at: new Date() } : {}),

        // The GeoParquet columns, flattened to CSV by the extractor. `id` is Overture's GERS
        // identifier — stable across releases, which is exactly what an identity field needs.
        field_mapping: {
            name: 'name',
            addressLine1: 'address',
            cityName: 'city',
            regionCode: 'state',
            postalCode: 'postcode',
            countryName: 'country',
            categories: 'category',
            phone: 'phone',
            website: 'website',
            email: 'email',
            // Coordinates. Absent from the first mapping, which is why 40,480 listings had no
            // position and needed a separate re-pull: no geo in schema.org, no distance sort,
            // no local-pack eligibility. The importer always supported these fields; only the
            // mapping omitted them.
            latitude: 'latitude',
            longitude: 'longitude',
            sourceReference: 'external_id',
        },
        notes: 'Places theme only. Verify sources.license per release before importing.',
    };

    const [provider] = await db.DirectoryProvider.findOrCreate({
        where: { provider_key: PROVIDER_KEY }, defaults: config,
    });
    await provider.update(config);
    providerRegistry.invalidate(PROVIDER_KEY);

    const categories = await db.DirectoryCategory.findAll({
        where: { is_active: true }, attributes: ['id', 'slug'],
    });
    const bySlug = new Map(categories.map((c) => [c.slug, c.id]));

    let mapped = 0;
    const missingTargets = [];
    for (const [sourceValue, canonicalSlug] of Object.entries(CATEGORY_MAP)) {
        const categoryId = bySlug.get(canonicalSlug);
        if (!categoryId) { missingTargets.push(canonicalSlug); continue; }

        // The lookup key MUST come from the service's own normaliser. Hand-rolling it (a plain
        // toLowerCase, say) produces keys that never match at read time, and the failure is
        // silent — every category simply lands in the review queue as if unmapped.
        const key = normalizePlaceName(sourceValue);
        const [row] = await db.DirectoryCategoryMapping.findOrCreate({
            where: { source_provider: PROVIDER_KEY, source_value_normalized: key },
            defaults: {
                source_provider: PROVIDER_KEY,
                source_value: sourceValue,
                source_value_normalized: key,
                category_id: categoryId,
                status: 'mapped',
                occurrences: 0,
            },
        });
        await row.update({ category_id: categoryId, status: 'mapped' });
        mapped += 1;
    }

    return { provider, mapped, missingTargets: [...new Set(missingTargets)] };
}

if (require.main === module) {
    seed({ releaseVersion: process.env.OVERTURE_RELEASE || null })
        .then(({ provider, mapped, missingTargets }) => {
            console.log(`[overture] provider "${provider.provider_key}" configured`);
            console.log(`[overture] ${mapped} category mappings`);
            if (missingTargets.length) {
                console.warn(`[overture] canonical categories not found: ${missingTargets.join(', ')}`);
            }
            if (!provider.license_verified_at) {
                console.warn('[overture] licence NOT yet verified by an administrator — pre-flight will warn');
            }
            return db.sequelize.close();
        })
        .catch((err) => { console.error('[overture] seed failed:', err.message); process.exit(1); });
}

module.exports = { PROVIDER_KEY, ATTRIBUTION, CATEGORY_MAP, seed };
