const BATCH_STATUSES = [
    'pending',
    'validating',            // pre-flight running
    'ready',                 // pre-flight passed; waiting for a worker
    'queued',
    'processing',
    'pausing', 'paused',     // graceful stop between chunks — resumable
    'cancelling', 'cancelled',
    'completed', 'completed_with_errors',
    'needs_review',          // finished, but enough went to review that it is not "clean"
    'failed',
];
// States from which no further processing happens. `paused` is deliberately NOT terminal:
// a paused batch is mid-run and still owns its checkpoint.
const TERMINAL_STATUSES = [
    'cancelled', 'completed', 'completed_with_errors', 'needs_review', 'failed',
];
// States a worker may pick up.
const RESUMABLE_STATUSES = ['pending', 'ready', 'queued', 'paused', 'processing'];

module.exports = function (sequelize, DataTypes) {
    // One row per submitted import file/feed. `idempotency_key` is unique so a retried
    // submission collides instead of reprocessing; `last_processed_offset` lets a crashed
    // worker resume mid-file rather than replaying millions of rows.
    const Batch = sequelize.define('directory_import_batches', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        source_type: { type: DataTypes.STRING(40), allowNull: false, validate: { isIn: [['csv', 'json', 'api', 'licensed']] } },
        source_name: { type: DataTypes.STRING(255), allowNull: false },
        idempotency_key: { type: DataTypes.STRING(120), allowNull: false, unique: true },
        // VARCHAR + DB CHECK rather than a Postgres ENUM: ALTER TYPE ADD VALUE cannot run
        // inside a migration's transaction, so every new state would need its own migration.
        status: {
            type: DataTypes.STRING(32),
            allowNull: false,
            defaultValue: 'pending',
            validate: { isIn: [BATCH_STATUSES] },
        },
        source_provider: { type: DataTypes.STRING(80), allowNull: true },
        // Where the data lives and how its columns map. The BullMQ job carries only a batch
        // id, so dataset content never enters Redis.
        source_config: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
        provider_id: { type: DataTypes.UUID, allowNull: true },
        // Batch scoping: any combination of country / region / city / category.
        scope_country_id: { type: DataTypes.UUID, allowNull: true },
        scope_region_id: { type: DataTypes.UUID, allowNull: true },
        scope_city_id: { type: DataTypes.UUID, allowNull: true },
        scope_category_id: { type: DataTypes.UUID, allowNull: true },
        // True only when this batch IS the provider's full authoritative dataset — the sole
        // condition under which a record's absence may be read as withdrawal.
        is_snapshot: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        total_records: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        processed_records: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        created_records: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        updated_records: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        skipped_records: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        failed_records: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        successful_records: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        review_records: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        duplicate_records: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        unchanged_records: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        last_processed_offset: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        error_message: { type: DataTypes.TEXT, allowNull: true },
        started_at: { type: DataTypes.DATE, allowNull: true },
        finished_at: { type: DataTypes.DATE, allowNull: true },
        queued_at: { type: DataTypes.DATE, allowNull: true },
        cancelled_at: { type: DataTypes.DATE, allowNull: true },
        // Set by the admin cancel endpoint. The worker polls it between chunks, so
        // cancellation is cooperative — never a process kill mid-transaction.
        cancel_requested: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        // Cooperative pause, polled between chunks exactly like cancel_requested — so a pause
        // never interrupts a transaction, and the checkpoint stays truthful.
        pause_requested: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        paused_at: { type: DataTypes.DATE, allowNull: true },
        resumed_at: { type: DataTypes.DATE, allowNull: true },

        // --- reproducibility -------------------------------------------------------------
        // Identifies the exact bytes processed, so a re-run under the same batch identity
        // cannot silently be a different file.
        source_checksum: { type: DataTypes.STRING(64), allowNull: true },
        source_bytes: { type: DataTypes.BIGINT, allowNull: true },
        source_retrieved_at: { type: DataTypes.DATE, allowNull: true },
        // Field mapping, licence flags and thresholds AS THEY WERE at run start. Provider
        // configuration is mutable; this is what keeps a finished run explainable.
        config_snapshot: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
        // Processes and reports, writes no business data.
        is_dry_run: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },

        // --- worker coordination -----------------------------------------------------------
        // A lease rather than a lock: a crashed worker's claim EXPIRES instead of stranding
        // the batch, which a boolean "in progress" flag cannot do.
        worker_lease_id: { type: DataTypes.STRING(64), allowNull: true },
        worker_lease_expires_at: { type: DataTypes.DATE, allowNull: true },

        // --- durable statistics ------------------------------------------------------------
        // Written once at completion so a dashboard never re-scans millions of rows.
        duration_ms: { type: DataTypes.BIGINT, allowNull: true },
        records_per_second: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
        geography_review_records: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        category_review_records: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        license_rejected_records: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        quality_rejected_records: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        // Adapter-shaped checkpoint (byte offset, API cursor, page token). Kept beside
        // last_processed_offset because a CSV byte position and an API cursor are not the
        // same kind of thing and neither is universally available.
        checkpoint_state: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },

        created_by: { type: DataTypes.STRING(64), allowNull: true },
    }, {
        tableName: 'directory_import_batches',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        indexes: [{ fields: ['status'] }],
    });
    Batch.STATUSES = BATCH_STATUSES;
    Batch.TERMINAL_STATUSES = TERMINAL_STATUSES;
    Batch.RESUMABLE_STATUSES = RESUMABLE_STATUSES;
    return Batch;
};
