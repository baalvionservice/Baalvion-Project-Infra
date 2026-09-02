'use strict';

// Provider-agnostic ingestion.
//
// Two structural changes:
//
// 1. `directory_providers` — every provider-specific behaviour (field mapping, category
//    mapping, identity strategy, priority, licence permissions) becomes a ROW, not code.
//    Adding provider #100 must not touch the importer.
//
// 2. `directory_business_sources` — a canonical business may be described by several
//    providers. Source identity moves off `directory_businesses` (where it could only ever
//    hold one provider) onto this join, scoped `(provider_id, external_id)` so Provider A's
//    "12345" and Provider B's "12345" are different things.
//
// The canonical business row becomes a PROJECTION of its sources, chosen deterministically by
// provider priority — see service/directory/conflictResolutionService.js. No source data is
// ever destroyed by that projection.
module.exports = {
    async up(queryInterface, Sequelize) {
        const schema = 'imperialpedia';
        const q = (sql) => queryInterface.sequelize.query(sql);

        await queryInterface.createTable(
            { tableName: 'directory_providers', schema },
            {
                id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
                provider_key: { type: Sequelize.STRING(80), allowNull: false, unique: true },
                name: { type: Sequelize.STRING(160), allowNull: false },
                // csv | ndjson | json | api — selects the adapter. Free-form so a new adapter
                // is a registry entry, not a migration.
                source_type: { type: Sequelize.STRING(40), allowNull: false, defaultValue: 'csv' },
                adapter: { type: Sequelize.STRING(40), allowNull: true },

                enabled: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
                // Higher wins a field conflict. Admin-tunable without a deploy.
                priority: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 50 },

                // Which source column carries this provider's stable record id.
                identity_field: { type: Sequelize.STRING(120), allowNull: false, defaultValue: 'external_id' },
                // incremental = a delta feed; snapshot = the full authoritative dataset, which
                // is the ONLY case where a missing record may mean "withdrawn".
                update_strategy: { type: Sequelize.STRING(24), allowNull: false, defaultValue: 'incremental' },

                field_mapping: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
                category_mapping: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
                location_rules: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
                // Delimiter/quote/header and other adapter options.
                adapter_options: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },

                // --- licence permissions -----------------------------------------------
                // All default FALSE. A provider grants nothing until an admin explicitly
                // records the permission; the system must never infer a licence.
                can_import: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
                can_store: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
                can_display: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
                can_public_serve: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
                can_index: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
                attribution_required: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
                attribution_text: { type: Sequelize.STRING(500), allowNull: true },
                license_name: { type: Sequelize.STRING(160), allowNull: true },
                license_url: { type: Sequelize.STRING(2048), allowNull: true },
                license_version: { type: Sequelize.STRING(40), allowNull: true },
                license_verified_at: { type: Sequelize.DATE, allowNull: true },
                license_verified_by: { type: Sequelize.STRING(64), allowNull: true },
                notes: { type: Sequelize.TEXT, allowNull: true },

                // Rollups for the admin provider dashboard.
                business_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
                last_import_at: { type: Sequelize.DATE, allowNull: true },

                created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
                updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
            }
        );
        await q(`
            ALTER TABLE imperialpedia.directory_providers
                ADD CONSTRAINT directory_providers_update_strategy_check
                CHECK (update_strategy IN ('incremental','snapshot'))
        `);
        await queryInterface.addIndex({ tableName: 'directory_providers', schema }, ['enabled']);
        await queryInterface.addIndex({ tableName: 'directory_providers', schema }, ['priority']);

        // ---- business sources -------------------------------------------------------------
        await queryInterface.createTable(
            { tableName: 'directory_business_sources', schema },
            {
                id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
                business_id: {
                    type: Sequelize.UUID, allowNull: false,
                    references: { model: { tableName: 'directory_businesses', schema }, key: 'id' },
                    onDelete: 'CASCADE',
                },
                provider_id: {
                    type: Sequelize.UUID, allowNull: false,
                    references: { model: { tableName: 'directory_providers', schema }, key: 'id' },
                    // RESTRICT: disabling or removing a provider must never silently cascade
                    // away the businesses that depended on it.
                    onDelete: 'RESTRICT',
                },
                external_id: { type: Sequelize.STRING(255), allowNull: false },

                // This provider's contribution, verbatim. The canonical business row is a
                // projection over these; nothing here is overwritten by that projection.
                field_values: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
                raw_payload: { type: Sequelize.JSONB, allowNull: true },

                // Provenance.
                first_import_batch_id: { type: Sequelize.UUID, allowNull: true },
                last_import_batch_id: { type: Sequelize.UUID, allowNull: true },
                first_seen_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
                last_seen_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
                // Content hash of field_values — lets a re-import skip an unchanged record
                // without diffing every column.
                content_hash: { type: Sequelize.STRING(64), allowNull: true },

                // active | missing_in_latest | withdrawn. A record absent from a snapshot is
                // flagged, never deleted.
                status: { type: Sequelize.STRING(24), allowNull: false, defaultValue: 'active' },

                created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
                updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
            }
        );
        await q(`
            ALTER TABLE imperialpedia.directory_business_sources
                ADD CONSTRAINT directory_business_sources_status_check
                CHECK (status IN ('active','missing_in_latest','withdrawn'))
        `);
        // THE identity rule: scoped by provider, so two providers may legitimately reuse an id.
        await q(`
            CREATE UNIQUE INDEX directory_business_sources_provider_external_unique
                ON imperialpedia.directory_business_sources (provider_id, external_id)
        `);
        await queryInterface.addIndex({ tableName: 'directory_business_sources', schema }, ['business_id']);
        await queryInterface.addIndex({ tableName: 'directory_business_sources', schema }, ['provider_id', 'status']);
        await queryInterface.addIndex({ tableName: 'directory_business_sources', schema }, ['last_import_batch_id']);

        // ---- businesses: identity moves out --------------------------------------------
        // The old single-provider unique index cannot express "this business is described by
        // three providers", so identity now lives on directory_business_sources.
        await q(`DROP INDEX IF EXISTS imperialpedia.directory_businesses_provider_source_unique`);
        await queryInterface.addColumn(
            { tableName: 'directory_businesses', schema },
            // Denormalised winner of the priority contest — lets listing queries filter by
            // provider licence without joining every source row.
            'primary_provider_id',
            { type: Sequelize.UUID, allowNull: true }
        );
        await queryInterface.addIndex({ tableName: 'directory_businesses', schema }, ['primary_provider_id']);

        // ---- batches: provider FK + wider scoping ---------------------------------------
        const batches = { tableName: 'directory_import_batches', schema };
        await queryInterface.addColumn(batches, 'provider_id', { type: Sequelize.UUID, allowNull: true });
        await queryInterface.addColumn(batches, 'scope_region_id', { type: Sequelize.UUID, allowNull: true });
        await queryInterface.addColumn(batches, 'scope_category_id', { type: Sequelize.UUID, allowNull: true });
        // Marks a batch as the provider's full authoritative dataset — the only condition
        // under which absence may be interpreted as withdrawal.
        await queryInterface.addColumn(batches, 'is_snapshot', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false });
        await queryInterface.addColumn(batches, 'unchanged_records', { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 });
        await queryInterface.addIndex(batches, ['provider_id']);
    },

    async down(queryInterface) {
        const schema = 'imperialpedia';
        const q = (sql) => queryInterface.sequelize.query(sql);
        const batches = { tableName: 'directory_import_batches', schema };
        for (const col of ['unchanged_records', 'is_snapshot', 'scope_category_id', 'scope_region_id', 'provider_id']) {
            await queryInterface.removeColumn(batches, col);
        }
        await queryInterface.removeColumn({ tableName: 'directory_businesses', schema }, 'primary_provider_id');
        await queryInterface.dropTable({ tableName: 'directory_business_sources', schema });
        await queryInterface.dropTable({ tableName: 'directory_providers', schema });
        await q(`
            CREATE UNIQUE INDEX directory_businesses_provider_source_unique
                ON imperialpedia.directory_businesses (source_provider, source_reference)
                WHERE source_provider IS NOT NULL AND source_reference IS NOT NULL
        `);
    },
};
