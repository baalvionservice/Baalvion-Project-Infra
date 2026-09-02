'use strict';

// Core directory entity plus its category pivot and slug-history table.
//
// Deliberately kept narrow: only attributes every business has. Hours, images, social links,
// services, attributes, contacts, reviews and claims each get their own table when they are
// actually built (see README in service/directory) rather than widening this row — at 100M+
// rows every added column is a real storage and cache-locality cost.
//
// The *_normalized columns exist for duplicate detection (service/directory/duplicateDetectionService.js).
// They are derived, never user-facing, and are recomputed on every write so a dedup sweep never
// has to normalise 100M rows on the fly.
module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.sequelize.query('CREATE SCHEMA IF NOT EXISTS imperialpedia');

        const geo = (t) => ({ model: { tableName: t, schema: 'imperialpedia' }, key: 'id' });

        await queryInterface.createTable(
            { tableName: 'directory_businesses', schema: 'imperialpedia' },
            {
                id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
                name: { type: Sequelize.STRING(255), allowNull: false },
                slug: { type: Sequelize.STRING(280), allowNull: false },
                legal_name: { type: Sequelize.STRING(255), allowNull: true },
                description: { type: Sequelize.TEXT, allowNull: true },
                short_description: { type: Sequelize.STRING(320), allowNull: true },

                website: { type: Sequelize.STRING(2048), allowNull: true },
                email: { type: Sequelize.STRING(320), allowNull: true },
                phone: { type: Sequelize.STRING(40), allowNull: true },
                // E.164 where derivable, else digits-only. Dedup + search key, not displayed.
                phone_normalized: { type: Sequelize.STRING(24), allowNull: true },

                address_line_1: { type: Sequelize.STRING(255), allowNull: true },
                address_line_2: { type: Sequelize.STRING(255), allowNull: true },
                postal_code: { type: Sequelize.STRING(24), allowNull: true },

                country_id: { type: Sequelize.UUID, allowNull: false, references: geo('directory_countries'), onDelete: 'RESTRICT' },
                region_id: { type: Sequelize.UUID, allowNull: true, references: geo('directory_regions'), onDelete: 'SET NULL' },
                city_id: { type: Sequelize.UUID, allowNull: true, references: geo('directory_cities'), onDelete: 'SET NULL' },
                locality_id: { type: Sequelize.UUID, allowNull: true, references: geo('directory_localities'), onDelete: 'SET NULL' },

                latitude: { type: Sequelize.DECIMAL(10, 7), allowNull: true },
                longitude: { type: Sequelize.DECIMAL(10, 7), allowNull: true },

                status: {
                    type: Sequelize.ENUM('draft', 'active', 'inactive', 'closed', 'duplicate'),
                    allowNull: false,
                    defaultValue: 'draft',
                },
                verification_status: {
                    type: Sequelize.ENUM('unverified', 'pending', 'verified'),
                    allowNull: false,
                    defaultValue: 'unverified',
                },

                // Import provenance. Together these are the idempotency key for re-runnable
                // imports — see the partial unique index below.
                source_type: { type: Sequelize.STRING(40), allowNull: true },
                source_reference: { type: Sequelize.STRING(255), allowNull: true },

                claimed_at: { type: Sequelize.DATE, allowNull: true },
                verified_at: { type: Sequelize.DATE, allowNull: true },

                // Dedup signals (derived — see normalizationService).
                name_normalized: { type: Sequelize.STRING(255), allowNull: true },
                website_domain: { type: Sequelize.STRING(255), allowNull: true },

                // 0-100, maintained on write. Drives the indexability rules in Phase 9 so a
                // thin stub is never handed to Google as an indexable page.
                completeness_score: { type: Sequelize.SMALLINT, allowNull: false, defaultValue: 0 },

                // When a merge decides this row is the duplicate, it points at the survivor.
                duplicate_of_id: { type: Sequelize.UUID, allowNull: true },

                created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
                updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
            }
        );

        const biz = { tableName: 'directory_businesses', schema: 'imperialpedia' };
        // Listing pages always filter by status, so every location index carries it.
        await queryInterface.addIndex(biz, ['city_id', 'status']);
        await queryInterface.addIndex(biz, ['region_id', 'status']);
        await queryInterface.addIndex(biz, ['country_id', 'status']);
        await queryInterface.addIndex(biz, ['locality_id', 'status']);
        await queryInterface.addIndex(biz, ['verification_status']);
        await queryInterface.addIndex(biz, ['latitude', 'longitude']);
        // Dedup lookup paths.
        await queryInterface.addIndex(biz, ['phone_normalized']);
        await queryInterface.addIndex(biz, ['website_domain']);
        await queryInterface.addIndex(biz, ['name_normalized', 'city_id']);
        await queryInterface.addIndex(biz, ['duplicate_of_id']);

        // Public URLs are /directory/{country}/{region}/{city}/{category}/{business}, so the
        // slug only has to be unique within its city. That keeps slugs human-readable
        // ("joes-pizza" in a hundred cities) instead of forcing a global -2/-3 suffix race.
        // COALESCE sentinel because city_id is nullable and SQL NULLs are distinct.
        await queryInterface.sequelize.query(`
            CREATE UNIQUE INDEX directory_businesses_city_slug_unique
                ON imperialpedia.directory_businesses (
                    COALESCE(city_id, '00000000-0000-0000-0000-000000000000'::uuid),
                    slug
                )
        `);

        // Import idempotency: the same source record must never create a second row. Partial
        // so the many hand-created businesses with no source stay unconstrained.
        await queryInterface.sequelize.query(`
            CREATE UNIQUE INDEX directory_businesses_source_unique
                ON imperialpedia.directory_businesses (source_type, source_reference)
                WHERE source_type IS NOT NULL AND source_reference IS NOT NULL
        `);

        // Partial index over just the live rows — public listings never look at draft/closed,
        // and this keeps the hot index a fraction of the table's size.
        await queryInterface.sequelize.query(`
            CREATE INDEX directory_businesses_active_city_idx
                ON imperialpedia.directory_businesses (city_id, completeness_score DESC)
                WHERE status = 'active'
        `);

        // ---- pivot: a business belongs to many categories --------------------------------
        await queryInterface.createTable(
            { tableName: 'directory_business_categories', schema: 'imperialpedia' },
            {
                business_id: {
                    type: Sequelize.UUID,
                    allowNull: false,
                    primaryKey: true,
                    references: geo('directory_businesses'),
                    onDelete: 'CASCADE',
                },
                category_id: {
                    type: Sequelize.UUID,
                    allowNull: false,
                    primaryKey: true,
                    references: geo('directory_categories'),
                    onDelete: 'CASCADE',
                },
                // Exactly one primary category per business drives breadcrumbs and the
                // canonical URL; the rest are secondary listings.
                is_primary: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
                created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
                updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
            }
        );
        // Composite PK already covers (business_id, category_id). This is the reverse
        // direction — "every business in category X" is the single hottest listing query.
        await queryInterface.addIndex(
            { tableName: 'directory_business_categories', schema: 'imperialpedia' },
            ['category_id', 'business_id']
        );
        await queryInterface.sequelize.query(`
            CREATE UNIQUE INDEX directory_business_categories_one_primary
                ON imperialpedia.directory_business_categories (business_id)
                WHERE is_primary
        `);

        // ---- slug history: never break a published URL -----------------------------------
        await queryInterface.createTable(
            { tableName: 'directory_business_slug_history', schema: 'imperialpedia' },
            {
                id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
                business_id: { type: Sequelize.UUID, allowNull: false, references: geo('directory_businesses'), onDelete: 'CASCADE' },
                old_slug: { type: Sequelize.STRING(280), allowNull: false },
                // Captured at rename time: a business can move city, and the historic URL has
                // to keep resolving against the city it was published under.
                city_id: { type: Sequelize.UUID, allowNull: true },
                created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
                updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
            }
        );
        await queryInterface.sequelize.query(`
            CREATE UNIQUE INDEX directory_business_slug_history_lookup
                ON imperialpedia.directory_business_slug_history (
                    COALESCE(city_id, '00000000-0000-0000-0000-000000000000'::uuid),
                    old_slug
                )
        `);
    },

    async down(queryInterface) {
        await queryInterface.dropTable({ tableName: 'directory_business_slug_history', schema: 'imperialpedia' });
        await queryInterface.dropTable({ tableName: 'directory_business_categories', schema: 'imperialpedia' });
        await queryInterface.dropTable({ tableName: 'directory_businesses', schema: 'imperialpedia' });
        await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_directory_businesses_status"');
        await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_directory_businesses_verification_status"');
    },
};
