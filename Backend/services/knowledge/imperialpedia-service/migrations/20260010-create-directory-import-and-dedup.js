'use strict';

// Import pipeline + duplicate review queue.
//
// These exist now (rather than "later") because they are what makes a large import *safe*:
// a batch row gives retries something to resume from, a per-record row gives failed-record
// handling somewhere to land, and the candidate table is what stops an uncertain match from
// being silently auto-merged. No import of real data should run without them.
module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.sequelize.query('CREATE SCHEMA IF NOT EXISTS imperialpedia');

        await queryInterface.createTable(
            { tableName: 'directory_import_batches', schema: 'imperialpedia' },
            {
                id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
                source_type: { type: Sequelize.STRING(40), allowNull: false },   // csv | json | api | licensed
                source_name: { type: Sequelize.STRING(255), allowNull: false },  // filename / feed id
                // Caller-supplied idempotency key: re-submitting the same batch must not
                // reprocess it. Unique, so a retry collides instead of duplicating work.
                idempotency_key: { type: Sequelize.STRING(120), allowNull: false, unique: true },
                status: {
                    type: Sequelize.ENUM('pending', 'running', 'completed', 'failed', 'cancelled'),
                    allowNull: false,
                    defaultValue: 'pending',
                },
                total_records: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
                processed_records: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
                created_records: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
                updated_records: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
                skipped_records: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
                failed_records: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
                // Resume point for a crashed run — the worker restarts from this offset
                // instead of replaying the whole file.
                last_processed_offset: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
                error_message: { type: Sequelize.TEXT, allowNull: true },
                started_at: { type: Sequelize.DATE, allowNull: true },
                finished_at: { type: Sequelize.DATE, allowNull: true },
                created_by: { type: Sequelize.STRING(64), allowNull: true },
                created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
                updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
            }
        );
        await queryInterface.addIndex({ tableName: 'directory_import_batches', schema: 'imperialpedia' }, ['status']);

        await queryInterface.createTable(
            { tableName: 'directory_import_records', schema: 'imperialpedia' },
            {
                id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
                batch_id: {
                    type: Sequelize.UUID,
                    allowNull: false,
                    references: { model: { tableName: 'directory_import_batches', schema: 'imperialpedia' }, key: 'id' },
                    onDelete: 'CASCADE',
                },
                row_number: { type: Sequelize.INTEGER, allowNull: false },
                external_id: { type: Sequelize.STRING(255), allowNull: true },
                // Verbatim source row. Kept so a failed record can be re-run after a mapping
                // fix without needing the original file back.
                raw_payload: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
                status: {
                    type: Sequelize.ENUM('pending', 'created', 'updated', 'skipped', 'failed', 'needs_review'),
                    allowNull: false,
                    defaultValue: 'pending',
                },
                business_id: { type: Sequelize.UUID, allowNull: true },
                error_message: { type: Sequelize.TEXT, allowNull: true },
                attempts: { type: Sequelize.SMALLINT, allowNull: false, defaultValue: 0 },
                created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
                updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
            }
        );
        await queryInterface.addIndex({ tableName: 'directory_import_records', schema: 'imperialpedia' }, ['batch_id', 'status']);
        await queryInterface.addIndex(
            { tableName: 'directory_import_records', schema: 'imperialpedia' },
            ['batch_id', 'row_number'],
            { unique: true, name: 'directory_import_records_batch_row_unique' }
        );

        await queryInterface.createTable(
            { tableName: 'directory_duplicate_candidates', schema: 'imperialpedia' },
            {
                id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
                business_id: { type: Sequelize.UUID, allowNull: false },
                candidate_id: { type: Sequelize.UUID, allowNull: false },
                // 0.00-1.00 from duplicateDetectionService. Banding (auto/review/ignore) is a
                // service-level policy decision, not a column, so thresholds can be retuned
                // without a migration.
                confidence: { type: Sequelize.DECIMAL(4, 3), allowNull: false },
                // Which signals fired: {"phone":true,"website_domain":true,"name":0.92,...}
                signals: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
                status: {
                    type: Sequelize.ENUM('pending', 'merged', 'rejected', 'ignored'),
                    allowNull: false,
                    defaultValue: 'pending',
                },
                reviewed_by: { type: Sequelize.STRING(64), allowNull: true },
                reviewed_at: { type: Sequelize.DATE, allowNull: true },
                created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
                updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
            }
        );
        await queryInterface.addIndex({ tableName: 'directory_duplicate_candidates', schema: 'imperialpedia' }, ['status', 'confidence']);
        // A pair is one candidate regardless of which side was seen first — least/greatest
        // normalises the ordering so (A,B) and (B,A) collide.
        await queryInterface.sequelize.query(`
            CREATE UNIQUE INDEX directory_duplicate_candidates_pair_unique
                ON imperialpedia.directory_duplicate_candidates (
                    LEAST(business_id, candidate_id),
                    GREATEST(business_id, candidate_id)
                )
        `);
    },

    async down(queryInterface) {
        await queryInterface.dropTable({ tableName: 'directory_duplicate_candidates', schema: 'imperialpedia' });
        await queryInterface.dropTable({ tableName: 'directory_import_records', schema: 'imperialpedia' });
        await queryInterface.dropTable({ tableName: 'directory_import_batches', schema: 'imperialpedia' });
        for (const t of ['directory_import_batches_status', 'directory_import_records_status', 'directory_duplicate_candidates_status']) {
            await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "enum_${t}"`);
        }
    },
};
