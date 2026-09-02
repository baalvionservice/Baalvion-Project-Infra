'use strict';

// Production bulk ingestion: durable lifecycle, reproducible runs, geography aliases and
// explainable quality scoring.
//
// Everything here EXTENDS what Prompt 3 built. The streaming adapters, chunking, content-hash
// short-circuit, (provider, external_id) identity and offset checkpointing already work; what
// they lacked was the operational layer around them — the ability to pause a run, to know
// exactly which file produced it, to stop two workers colliding, and to answer "why was this
// record not published?" without re-deriving it.
//
// Four groups:
//
//   1. LIFECYCLE — pause/resume as durable state, plus a worker lease so a restarted queue
//      cannot put two workers on one batch.
//   2. REPRODUCIBILITY — source checksum and a configuration snapshot, so a run can be
//      explained months later even after mappings, priorities and licences have changed.
//   3. GEOGRAPHY ALIASES — the table locationResolverService already anticipates. Unknown
//      places go to review; only an explicitly verified alias resolves automatically.
//   4. QUALITY — a deterministic, explainable score. Not an "AI score": every point is
//      attributable to a stated signal.

module.exports = {
    async up(queryInterface, Sequelize) {
        const schema = 'imperialpedia';
        const batches = { tableName: 'directory_import_batches', schema };
        const businesses = { tableName: 'directory_businesses', schema };
        const q = (sql) => queryInterface.sequelize.query(sql);

        // --- 1. LIFECYCLE ------------------------------------------------------------------
        // The status CHECK is replaced rather than extended: a Postgres ENUM would have needed
        // ALTER TYPE ADD VALUE, which cannot run inside a migration transaction — which is
        // exactly why the original chose VARCHAR + CHECK.
        await q(`ALTER TABLE ${schema}.directory_import_batches DROP CONSTRAINT IF EXISTS directory_import_batches_status_check`);
        await q(`
            ALTER TABLE ${schema}.directory_import_batches
              ADD CONSTRAINT directory_import_batches_status_check CHECK (status IN (
                'pending',
                'validating',              -- pre-flight running
                'ready',                   -- pre-flight passed, awaiting a worker
                'queued',
                'processing',
                'pausing', 'paused',       -- graceful stop between chunks, resumable
                'cancelling', 'cancelled',
                'completed', 'completed_with_errors',
                'needs_review',            -- finished, but too much went to a review queue to call it clean
                'failed'
              ))
        `);

        const batchColumns = {
            // Cooperative pause, mirroring the existing cancel_requested. Polled between
            // chunks so a pause never interrupts a transaction mid-write.
            pause_requested: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
            paused_at: { type: Sequelize.DATE, allowNull: true },
            resumed_at: { type: Sequelize.DATE, allowNull: true },

            // --- 2. REPRODUCIBILITY -------------------------------------------------------
            // Identifies the exact bytes processed. Without it, a re-run under the same batch
            // identity could silently process a different file and nobody could tell.
            source_checksum: { type: Sequelize.STRING(64), allowNull: true },
            source_bytes: { type: Sequelize.BIGINT, allowNull: true },
            source_retrieved_at: { type: Sequelize.DATE, allowNull: true },
            // Field mapping, category-mapping version, licence flags and thresholds AS THEY
            // WERE when the run started. Provider configuration is mutable; this is the only
            // way a completed run stays explainable after it changes.
            config_snapshot: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },

            // A dry run processes and reports but writes no business data. Held on the row so
            // a worker picking the job up later cannot forget which kind of run it is.
            is_dry_run: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },

            // Worker coordination. A lease, not a lock: a crashed worker's claim expires
            // instead of stranding the batch forever, which a plain boolean "in progress"
            // flag cannot do.
            worker_lease_id: { type: Sequelize.STRING(64), allowNull: true },
            worker_lease_expires_at: { type: Sequelize.DATE, allowNull: true },

            // Durable statistics. Computed once at completion so an admin dashboard never
            // re-scans millions of rows to draw a progress bar.
            duration_ms: { type: Sequelize.BIGINT, allowNull: true },
            records_per_second: { type: Sequelize.DECIMAL(12, 2), allowNull: true },
            geography_review_records: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
            category_review_records: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
            license_rejected_records: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
            quality_rejected_records: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
            // Byte offset for file sources where the adapter can report one. Kept beside the
            // record offset rather than replacing it: an API cursor and a CSV byte position
            // are not the same kind of thing, and neither is universally available.
            checkpoint_state: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
        };
        for (const [name, spec] of Object.entries(batchColumns)) {
            await queryInterface.addColumn(batches, name, spec);
        }
        // The worker's claim query: unleased or expired-lease batches that are ready to run.
        await q(`
            CREATE INDEX IF NOT EXISTS directory_import_batches_claimable_idx
                ON ${schema}.directory_import_batches (status, worker_lease_expires_at)
                WHERE status IN ('ready', 'queued', 'processing', 'pausing')
        `);

        // --- 3. GEOGRAPHY ALIASES -----------------------------------------------------------
        //
        // The table locationResolverService was written against ("alias match — NOT AVAILABLE:
        // no alias table exists yet"). Every row is an EXPLICIT, attributable mapping: "CA" ->
        // California, "Bombay" -> Mumbai. There is deliberately no mechanism for the importer
        // to create one — fuzzy auto-aliasing is how a directory ends up with three cities
        // named after the same place and a geography nobody can trust.
        await queryInterface.createTable({ tableName: 'directory_geography_aliases', schema }, {
            id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
            // country | region | city | locality
            entity_type: { type: Sequelize.STRING(16), allowNull: false },
            // The canonical row this alias points at. No FK, because the target table varies
            // by entity_type; integrity is enforced by the service that writes these.
            entity_id: { type: Sequelize.UUID, allowNull: false },
            // The provider's spelling, and a normalised form for lookup.
            alias: { type: Sequelize.STRING(200), allowNull: false },
            alias_normalized: { type: Sequelize.STRING(200), allowNull: false },
            // Scope. NULL provider = applies to every provider; a value scopes the alias to
            // one dataset, because "CA" means California in one feed and Canada in another.
            provider_id: {
                type: Sequelize.UUID, allowNull: true,
                references: { model: { tableName: 'directory_providers', schema }, key: 'id' },
                onDelete: 'CASCADE',
            },
            // Disambiguates aliases that are only valid inside a parent (a city alias that
            // means one thing in Texas and another in California).
            parent_country_id: { type: Sequelize.UUID, allowNull: true },
            parent_region_id: { type: Sequelize.UUID, allowNull: true },
            // Who approved it. An alias is a decision with consequences for every future
            // import, so it carries attribution rather than appearing anonymously.
            created_by: { type: Sequelize.STRING(64), allowNull: true },
            source: { type: Sequelize.STRING(24), allowNull: false, defaultValue: 'manual' },
            notes: { type: Sequelize.TEXT, allowNull: true },
            is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
            created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
            updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
        });
        // The resolver's hot path: normalised alias + type, optionally scoped by provider.
        await q(`
            CREATE INDEX IF NOT EXISTS directory_geography_aliases_lookup_idx
                ON ${schema}.directory_geography_aliases (entity_type, alias_normalized)
                WHERE is_active = true
        `);
        // One meaning per (type, alias, provider, parent). COALESCE gives the NULLs a stable
        // value so a global alias and a provider-scoped one do not both slip past a plain
        // unique index, which treats every NULL as distinct.
        await q(`
            CREATE UNIQUE INDEX IF NOT EXISTS directory_geography_aliases_unique
                ON ${schema}.directory_geography_aliases (
                    entity_type, alias_normalized,
                    COALESCE(provider_id, '00000000-0000-0000-0000-000000000000'::uuid),
                    COALESCE(parent_country_id, '00000000-0000-0000-0000-000000000000'::uuid),
                    COALESCE(parent_region_id, '00000000-0000-0000-0000-000000000000'::uuid)
                )
        `);

        // --- 4. QUALITY ---------------------------------------------------------------------
        // Distinct from `completeness_score`, which measures how many FIELDS are populated.
        // Quality also accounts for how the record was resolved and what may be done with it:
        // geography confidence, category mapping, licence, duplicate state.
        await queryInterface.addColumn(businesses, 'quality_score', {
            type: Sequelize.SMALLINT, allowNull: false, defaultValue: 0,
        });
        // The reasons behind the number, so a rejection is explainable without re-running the
        // scorer against data that may since have changed.
        await queryInterface.addColumn(businesses, 'quality_flags', {
            type: Sequelize.JSONB, allowNull: false, defaultValue: {},
        });
        // How the geography was resolved: exact | alias | provider_mapping | coordinate |
        // fuzzy | unresolved. Drives whether a record may publish automatically.
        await queryInterface.addColumn(businesses, 'geography_confidence', {
            type: Sequelize.STRING(24), allowNull: true,
        });
        // The batch that last touched this row — makes "which import did this?" a lookup.
        await queryInterface.addColumn(businesses, 'last_import_batch_id', {
            type: Sequelize.UUID, allowNull: true,
        });
        await q(`
            CREATE INDEX IF NOT EXISTS directory_businesses_last_import_idx
                ON ${schema}.directory_businesses (last_import_batch_id)
                WHERE last_import_batch_id IS NOT NULL
        `);
    },

    async down(queryInterface) {
        const schema = 'imperialpedia';
        const q = (sql) => queryInterface.sequelize.query(sql);
        const batches = { tableName: 'directory_import_batches', schema };
        const businesses = { tableName: 'directory_businesses', schema };

        await q(`DROP INDEX IF EXISTS ${schema}.directory_businesses_last_import_idx`);
        for (const col of ['last_import_batch_id', 'geography_confidence', 'quality_flags', 'quality_score']) {
            await queryInterface.removeColumn(businesses, col);
        }
        await queryInterface.dropTable({ tableName: 'directory_geography_aliases', schema });
        await q(`DROP INDEX IF EXISTS ${schema}.directory_import_batches_claimable_idx`);
        for (const col of ['checkpoint_state', 'quality_rejected_records', 'license_rejected_records',
            'category_review_records', 'geography_review_records', 'records_per_second', 'duration_ms',
            'worker_lease_expires_at', 'worker_lease_id', 'is_dry_run', 'config_snapshot',
            'source_retrieved_at', 'source_bytes', 'source_checksum',
            'resumed_at', 'paused_at', 'pause_requested']) {
            await queryInterface.removeColumn(batches, col);
        }
        await q(`ALTER TABLE ${schema}.directory_import_batches DROP CONSTRAINT IF EXISTS directory_import_batches_status_check`);
        await q(`
            ALTER TABLE ${schema}.directory_import_batches
              ADD CONSTRAINT directory_import_batches_status_check CHECK (status IN (
                'pending','queued','processing','cancelling','cancelled',
                'completed','completed_with_errors','failed'))
        `);
    },
};
