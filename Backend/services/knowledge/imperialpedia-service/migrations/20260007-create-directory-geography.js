'use strict';

// Global business directory — geography spine (countries > regions > cities > localities).
//
// Lives in the same `imperialpedia` schema as articles/glossary but every table is
// `directory_`-prefixed so the directory module stays clearly separated from the existing
// article system (which owns the unprefixed `articles`, `entities`, `glossary_*` tables).
// The frontend already ships an unrelated src/data/countries.json for editorial country
// pages — prefixing keeps that concept and this one from being confused.
//
// Sized for a worldwide dataset: UUID PKs, slugs unique only within their parent scope so
// public URLs stay clean ("california", "san-francisco") without a global namespace fight.
module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.sequelize.query('CREATE SCHEMA IF NOT EXISTS imperialpedia');

        await queryInterface.createTable(
            { tableName: 'directory_countries', schema: 'imperialpedia' },
            {
                id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
                name: { type: Sequelize.STRING(120), allowNull: false },
                official_name: { type: Sequelize.STRING(200), allowNull: true },
                iso2: { type: Sequelize.CHAR(2), allowNull: false, unique: true },
                iso3: { type: Sequelize.CHAR(3), allowNull: false, unique: true },
                numeric_code: { type: Sequelize.CHAR(3), allowNull: true },
                slug: { type: Sequelize.STRING(140), allowNull: false, unique: true },
                phone_code: { type: Sequelize.STRING(8), allowNull: true },
                currency_code: { type: Sequelize.CHAR(3), allowNull: true },
                currency_name: { type: Sequelize.STRING(80), allowNull: true },
                default_locale: { type: Sequelize.STRING(12), allowNull: true },
                // Denormalised rollup maintained by the directory stats worker. Read constantly
                // by indexability checks and listing pages; recomputing it per request would be
                // a COUNT over a 100M-row table.
                business_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
                is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
                created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
                updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
            }
        );
        await queryInterface.addIndex({ tableName: 'directory_countries', schema: 'imperialpedia' }, ['is_active']);

        await queryInterface.createTable(
            { tableName: 'directory_regions', schema: 'imperialpedia' },
            {
                id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
                country_id: {
                    type: Sequelize.UUID,
                    allowNull: false,
                    references: { model: { tableName: 'directory_countries', schema: 'imperialpedia' }, key: 'id' },
                    onDelete: 'CASCADE',
                },
                name: { type: Sequelize.STRING(160), allowNull: false },
                slug: { type: Sequelize.STRING(180), allowNull: false },
                // state / province / territory / governorate / county / prefecture / ...
                // Free-form on purpose: administrative vocabulary differs per country and a
                // Postgres ENUM would need a migration every time we onboard a new one.
                type: { type: Sequelize.STRING(40), allowNull: true },
                code: { type: Sequelize.STRING(12), allowNull: true },
                business_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
                is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
                created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
                updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
            }
        );
        // Slug is unique per country, not globally — "california" may exist under several
        // countries and the public URL always carries the country segment.
        await queryInterface.addIndex(
            { tableName: 'directory_regions', schema: 'imperialpedia' },
            ['country_id', 'slug'],
            { unique: true, name: 'directory_regions_country_slug_unique' }
        );
        await queryInterface.addIndex({ tableName: 'directory_regions', schema: 'imperialpedia' }, ['country_id', 'is_active']);

        await queryInterface.createTable(
            { tableName: 'directory_cities', schema: 'imperialpedia' },
            {
                id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
                country_id: {
                    type: Sequelize.UUID,
                    allowNull: false,
                    references: { model: { tableName: 'directory_countries', schema: 'imperialpedia' }, key: 'id' },
                    onDelete: 'CASCADE',
                },
                // Nullable: city-states (Singapore) and several small countries have no
                // intermediate administrative division.
                region_id: {
                    type: Sequelize.UUID,
                    allowNull: true,
                    references: { model: { tableName: 'directory_regions', schema: 'imperialpedia' }, key: 'id' },
                    onDelete: 'SET NULL',
                },
                name: { type: Sequelize.STRING(160), allowNull: false },
                slug: { type: Sequelize.STRING(180), allowNull: false },
                latitude: { type: Sequelize.DECIMAL(10, 7), allowNull: true },
                longitude: { type: Sequelize.DECIMAL(10, 7), allowNull: true },
                population: { type: Sequelize.INTEGER, allowNull: true },
                timezone: { type: Sequelize.STRING(64), allowNull: true },
                business_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
                is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
                created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
                updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
            }
        );
        await queryInterface.addIndex({ tableName: 'directory_cities', schema: 'imperialpedia' }, ['region_id', 'is_active']);
        await queryInterface.addIndex({ tableName: 'directory_cities', schema: 'imperialpedia' }, ['country_id', 'is_active']);
        await queryInterface.addIndex({ tableName: 'directory_cities', schema: 'imperialpedia' }, ['latitude', 'longitude']);

        await queryInterface.createTable(
            { tableName: 'directory_localities', schema: 'imperialpedia' },
            {
                id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
                country_id: {
                    type: Sequelize.UUID,
                    allowNull: false,
                    references: { model: { tableName: 'directory_countries', schema: 'imperialpedia' }, key: 'id' },
                    onDelete: 'CASCADE',
                },
                region_id: {
                    type: Sequelize.UUID,
                    allowNull: true,
                    references: { model: { tableName: 'directory_regions', schema: 'imperialpedia' }, key: 'id' },
                    onDelete: 'SET NULL',
                },
                city_id: {
                    type: Sequelize.UUID,
                    allowNull: true,
                    references: { model: { tableName: 'directory_cities', schema: 'imperialpedia' }, key: 'id' },
                    onDelete: 'SET NULL',
                },
                name: { type: Sequelize.STRING(160), allowNull: false },
                slug: { type: Sequelize.STRING(180), allowNull: false },
                latitude: { type: Sequelize.DECIMAL(10, 7), allowNull: true },
                longitude: { type: Sequelize.DECIMAL(10, 7), allowNull: true },
                // neighborhood / district / suburb / ward / ...
                type: { type: Sequelize.STRING(40), allowNull: true },
                business_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
                is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
                created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
                updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
            }
        );
        await queryInterface.addIndex({ tableName: 'directory_localities', schema: 'imperialpedia' }, ['city_id', 'is_active']);
        await queryInterface.addIndex({ tableName: 'directory_localities', schema: 'imperialpedia' }, ['country_id']);

        // City and locality slugs are unique within their immediate parent. city_id/region_id
        // are nullable and NULLs compare as distinct in a plain UNIQUE index, which would let
        // duplicates through for exactly the rows most likely to be imported sloppily — so the
        // uniqueness is expressed as a functional index over a COALESCE'd sentinel instead.
        await queryInterface.sequelize.query(`
            CREATE UNIQUE INDEX directory_cities_scope_slug_unique
                ON imperialpedia.directory_cities (
                    country_id,
                    COALESCE(region_id, '00000000-0000-0000-0000-000000000000'::uuid),
                    slug
                )
        `);
        await queryInterface.sequelize.query(`
            CREATE UNIQUE INDEX directory_localities_scope_slug_unique
                ON imperialpedia.directory_localities (
                    country_id,
                    COALESCE(city_id, '00000000-0000-0000-0000-000000000000'::uuid),
                    slug
                )
        `);
    },

    async down(queryInterface) {
        await queryInterface.dropTable({ tableName: 'directory_localities', schema: 'imperialpedia' });
        await queryInterface.dropTable({ tableName: 'directory_cities', schema: 'imperialpedia' });
        await queryInterface.dropTable({ tableName: 'directory_regions', schema: 'imperialpedia' });
        await queryInterface.dropTable({ tableName: 'directory_countries', schema: 'imperialpedia' });
    },
};
