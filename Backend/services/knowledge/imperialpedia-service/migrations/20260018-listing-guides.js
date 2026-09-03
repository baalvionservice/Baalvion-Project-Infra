'use strict';

/**
 * Editorial copy for a city x category listing page.
 *
 * The category's own `description` column already existed, but it is GLOBAL — one sentence
 * shared by every city — so it cannot say anything specific enough to be worth reading, and
 * indexabilityService was treating that shared string as evidence a page carried unique copy.
 * This table holds copy for one city and one category together, which is the grain at which a
 * listing page is actually distinct.
 *
 * `stats` stores the figures the copy was generated from. Keeping them means the text can be
 * checked against the data it claims, and regenerated when the underlying counts move, rather
 * than quietly ageing into a lie about a category that has doubled since.
 *
 * `source` separates generated copy from human-edited copy so a regeneration never silently
 * overwrites something a person wrote.
 */
module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.createTable(
            { schema: 'imperialpedia', tableName: 'directory_listing_guides' },
            {
                id: {
                    type: Sequelize.UUID, primaryKey: true,
                    defaultValue: Sequelize.literal('gen_random_uuid()'),
                },
                city_id: {
                    type: Sequelize.UUID, allowNull: true,
                    references: { model: { schema: 'imperialpedia', tableName: 'directory_cities' }, key: 'id' },
                    onDelete: 'CASCADE',
                },
                category_id: {
                    type: Sequelize.UUID, allowNull: true,
                    references: { model: { schema: 'imperialpedia', tableName: 'directory_categories' }, key: 'id' },
                    onDelete: 'CASCADE',
                },
                intro: { type: Sequelize.TEXT, allowNull: false },
                // The figures the copy asserts, so a reader of the database can verify the
                // prose against them and a regenerator can tell whether they have moved.
                stats: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
                // 'generated' may be overwritten by a regeneration; 'edited' never is.
                source: { type: Sequelize.STRING(16), allowNull: false, defaultValue: 'generated' },
                status: { type: Sequelize.STRING(16), allowNull: false, defaultValue: 'published' },
                generated_at: { type: Sequelize.DATE, allowNull: true },
                created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
                updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
            },
        );

        // One guide per (city, category). NULLS NOT DISTINCT so a city-only or category-only
        // guide cannot be inserted twice — without it Postgres treats every NULL as unique and
        // the constraint silently permits duplicates at exactly the rows we most want unique.
        await queryInterface.sequelize.query(`
            CREATE UNIQUE INDEX directory_listing_guides_scope_uniq
                ON imperialpedia.directory_listing_guides (city_id, category_id)
                NULLS NOT DISTINCT
        `);
        await queryInterface.addIndex(
            { schema: 'imperialpedia', tableName: 'directory_listing_guides' },
            ['status'], { name: 'directory_listing_guides_status_idx' },
        );
    },

    async down(queryInterface) {
        await queryInterface.dropTable({ schema: 'imperialpedia', tableName: 'directory_listing_guides' });
    },
};
