'use strict';

// Import pipeline: richer batch lifecycle, location review queue, category mapping, and a
// provider-scoped source identity for idempotency.
//
// Status columns move from Postgres ENUM to VARCHAR + CHECK. `ALTER TYPE ... ADD VALUE`
// cannot run inside a transaction block, which is exactly where a migration runner puts it,
// and every future state would need another migration. A CHECK constraint gives the same
// integrity guarantee and can be swapped in one statement.
module.exports = {
    async up(queryInterface, Sequelize) {
        const schema = 'imperialpedia';
        const batches = { tableName: 'directory_import_batches', schema };
        const records = { tableName: 'directory_import_records', schema };
        const businesses = { tableName: 'directory_businesses', schema };
        const q = (sql) => queryInterface.sequelize.query(sql);

        // ---- batch: enum -> checked varchar, plus the new lifecycle states ---------------
        await q(`
            ALTER TABLE imperialpedia.directory_import_batches
                ALTER COLUMN status DROP DEFAULT,
                ALTER COLUMN status TYPE VARCHAR(32) USING status::text,
                ALTER COLUMN status SET DEFAULT 'pending'
        `);
        // Legacy 'running' rows are carried forward onto the new 'processing' name.
        await q(`UPDATE imperialpedia.directory_import_batches SET status = 'processing' WHERE status = 'running'`);
        await q(`
            ALTER TABLE imperialpedia.directory_import_batches
                ADD CONSTRAINT directory_import_batches_status_check
                CHECK (status IN ('pending','queued','processing','cancelling','cancelled',
                                  'completed','completed_with_errors','failed'))
        `);
        await q(`DROP TYPE IF EXISTS "enum_directory_import_batches_status"`);

        await queryInterface.addColumn(batches, 'source_provider', { type: Sequelize.STRING(80), allowNull: true });
        // The job payload is just a batch id; the actual source location and column mapping
        // live here so Redis never carries dataset content.
        await queryInterface.addColumn(batches, 'source_config', { type: Sequelize.JSONB, allowNull: false, defaultValue: {} });
        // One-city safety mode: records outside this scope are rejected, not imported.
        await queryInterface.addColumn(batches, 'scope_country_id', { type: Sequelize.UUID, allowNull: true });
        await queryInterface.addColumn(batches, 'scope_city_id', { type: Sequelize.UUID, allowNull: true });
        await queryInterface.addColumn(batches, 'successful_records', { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 });
        await queryInterface.addColumn(batches, 'review_records', { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 });
        await queryInterface.addColumn(batches, 'duplicate_records', { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 });
        await queryInterface.addColumn(batches, 'queued_at', { type: Sequelize.DATE, allowNull: true });
        await queryInterface.addColumn(batches, 'cancelled_at', { type: Sequelize.DATE, allowNull: true });
        // Set by the admin cancel endpoint; the worker polls it between chunks so cancellation
        // is cooperative rather than a process kill.
        await queryInterface.addColumn(batches, 'cancel_requested', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false });

        // ---- records: same enum -> checked varchar, plus 'processing' -------------------
        await q(`
            ALTER TABLE imperialpedia.directory_import_records
                ALTER COLUMN status DROP DEFAULT,
                ALTER COLUMN status TYPE VARCHAR(32) USING status::text,
                ALTER COLUMN status SET DEFAULT 'pending'
        `);
        await q(`
            ALTER TABLE imperialpedia.directory_import_records
                ADD CONSTRAINT directory_import_records_status_check
                CHECK (status IN ('pending','processing','created','updated','imported',
                                  'skipped','failed','needs_review','duplicate'))
        `);
        await q(`DROP TYPE IF EXISTS "enum_directory_import_records_status"`);
        // Machine-readable failure classification, alongside the human error_message.
        await queryInterface.addColumn(records, 'failure_code', { type: Sequelize.STRING(48), allowNull: true });
        // The normalized record as the pipeline understood it — the audit trail between the
        // raw payload and the business row.
        await queryInterface.addColumn(records, 'normalized_payload', { type: Sequelize.JSONB, allowNull: true });

        // ---- business source identity ---------------------------------------------------
        // source_type says WHAT FORMAT the row arrived in (csv/json/api). Provider identity
        // was missing, so two providers using the same external id collided. The idempotency
        // key becomes (source_provider, source_reference).
        await queryInterface.addColumn(businesses, 'source_provider', { type: Sequelize.STRING(80), allowNull: true });
        await q(`DROP INDEX IF EXISTS imperialpedia.directory_businesses_source_unique`);
        await q(`
            CREATE UNIQUE INDEX directory_businesses_provider_source_unique
                ON imperialpedia.directory_businesses (source_provider, source_reference)
                WHERE source_provider IS NOT NULL AND source_reference IS NOT NULL
        `);

        // ---- location review queue ------------------------------------------------------
        await queryInterface.createTable(
            { tableName: 'directory_location_reviews', schema },
            {
                id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
                import_batch_id: {
                    type: Sequelize.UUID, allowNull: false,
                    references: { model: batches, key: 'id' }, onDelete: 'CASCADE',
                },
                import_record_id: {
                    type: Sequelize.UUID, allowNull: true,
                    references: { model: records, key: 'id' }, onDelete: 'CASCADE',
                },
                // Verbatim source strings — what the provider actually said.
                source_country: { type: Sequelize.STRING(200), allowNull: true },
                source_region: { type: Sequelize.STRING(200), allowNull: true },
                source_city: { type: Sequelize.STRING(200), allowNull: true },
                source_locality: { type: Sequelize.STRING(200), allowNull: true },

                candidate_country_id: { type: Sequelize.UUID, allowNull: true },
                candidate_region_id: { type: Sequelize.UUID, allowNull: true },
                candidate_city_id: { type: Sequelize.UUID, allowNull: true },
                // Runner-up matches, so a reviewer can see WHY it was ambiguous rather than
                // being shown one suggestion with no context.
                alternatives: { type: Sequelize.JSONB, allowNull: false, defaultValue: [] },

                confidence_score: { type: Sequelize.DECIMAL(4, 3), allowNull: false, defaultValue: 0 },
                reason: { type: Sequelize.STRING(255), allowNull: true },
                status: { type: Sequelize.STRING(16), allowNull: false, defaultValue: 'pending' },
                reviewed_by: { type: Sequelize.STRING(64), allowNull: true },
                reviewed_at: { type: Sequelize.DATE, allowNull: true },
                created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
                updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
            }
        );
        await q(`
            ALTER TABLE imperialpedia.directory_location_reviews
                ADD CONSTRAINT directory_location_reviews_status_check
                CHECK (status IN ('pending','approved','rejected','ignored'))
        `);
        await queryInterface.addIndex({ tableName: 'directory_location_reviews', schema }, ['import_batch_id', 'status']);
        await queryInterface.addIndex({ tableName: 'directory_location_reviews', schema }, ['status', 'confidence_score']);

        // ---- category mapping -----------------------------------------------------------
        // Provider taxonomies never match ours. This maps them explicitly so an import can
        // never invent thousands of junk categories; unmapped values go to review.
        await queryInterface.createTable(
            { tableName: 'directory_category_mappings', schema },
            {
                id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
                source_provider: { type: Sequelize.STRING(80), allowNull: false },
                source_value: { type: Sequelize.STRING(255), allowNull: false },
                // Normalized form of source_value — the actual lookup key.
                source_value_normalized: { type: Sequelize.STRING(255), allowNull: false },
                category_id: {
                    type: Sequelize.UUID, allowNull: true,
                    references: { model: { tableName: 'directory_categories', schema }, key: 'id' },
                    onDelete: 'SET NULL',
                },
                // 'mapped' = use category_id. 'ignored' = deliberately drop this source value.
                // 'pending' = unmapped, awaiting a human decision.
                status: { type: Sequelize.STRING(16), allowNull: false, defaultValue: 'pending' },
                occurrences: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
                reviewed_by: { type: Sequelize.STRING(64), allowNull: true },
                created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
                updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
            }
        );
        await q(`
            ALTER TABLE imperialpedia.directory_category_mappings
                ADD CONSTRAINT directory_category_mappings_status_check
                CHECK (status IN ('pending','mapped','ignored'))
        `);
        await q(`
            CREATE UNIQUE INDEX directory_category_mappings_provider_value_unique
                ON imperialpedia.directory_category_mappings (source_provider, source_value_normalized)
        `);
        await queryInterface.addIndex({ tableName: 'directory_category_mappings', schema }, ['status']);
    },

    async down(queryInterface) {
        const schema = 'imperialpedia';
        const q = (sql) => queryInterface.sequelize.query(sql);
        await queryInterface.dropTable({ tableName: 'directory_category_mappings', schema });
        await queryInterface.dropTable({ tableName: 'directory_location_reviews', schema });

        await q(`DROP INDEX IF EXISTS imperialpedia.directory_businesses_provider_source_unique`);
        await queryInterface.removeColumn({ tableName: 'directory_businesses', schema }, 'source_provider');
        await q(`
            CREATE UNIQUE INDEX directory_businesses_source_unique
                ON imperialpedia.directory_businesses (source_type, source_reference)
                WHERE source_type IS NOT NULL AND source_reference IS NOT NULL
        `);

        const records = { tableName: 'directory_import_records', schema };
        await queryInterface.removeColumn(records, 'normalized_payload');
        await queryInterface.removeColumn(records, 'failure_code');
        await q(`ALTER TABLE imperialpedia.directory_import_records DROP CONSTRAINT IF EXISTS directory_import_records_status_check`);

        const batches = { tableName: 'directory_import_batches', schema };
        for (const col of ['cancel_requested', 'cancelled_at', 'queued_at', 'duplicate_records',
            'review_records', 'successful_records', 'scope_city_id', 'scope_country_id',
            'source_config', 'source_provider']) {
            await queryInterface.removeColumn(batches, col);
        }
        await q(`ALTER TABLE imperialpedia.directory_import_batches DROP CONSTRAINT IF EXISTS directory_import_batches_status_check`);
    },
};
