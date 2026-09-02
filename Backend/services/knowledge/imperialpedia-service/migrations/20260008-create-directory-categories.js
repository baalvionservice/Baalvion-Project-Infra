'use strict';

// Directory category tree — unlimited depth via parent_id self-reference.
//
// Categories are DATA, never hardcoded PHP/JS constants, so the taxonomy can be edited by
// admins and localised per market without a deploy. `path` and `depth` are maintained
// denormalisations of the ancestor chain: rendering "Restaurants > Indian Restaurants"
// breadcrumbs or querying a whole subtree via recursive CTE on every request does not scale,
// and a materialised path answers both with one indexed lookup.
module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.sequelize.query('CREATE SCHEMA IF NOT EXISTS imperialpedia');

        await queryInterface.createTable(
            { tableName: 'directory_categories', schema: 'imperialpedia' },
            {
                id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
                parent_id: {
                    type: Sequelize.UUID,
                    allowNull: true,
                    references: { model: { tableName: 'directory_categories', schema: 'imperialpedia' }, key: 'id' },
                    onDelete: 'CASCADE',
                },
                name: { type: Sequelize.STRING(160), allowNull: false },
                slug: { type: Sequelize.STRING(180), allowNull: false, unique: true },
                description: { type: Sequelize.TEXT, allowNull: true },
                icon: { type: Sequelize.STRING(80), allowNull: true },
                // Materialised ancestor chain, e.g. "restaurants/indian-restaurants".
                // Subtree queries become `WHERE path LIKE 'restaurants/%'` against a btree index.
                path: { type: Sequelize.STRING(1024), allowNull: false, defaultValue: '' },
                depth: { type: Sequelize.SMALLINT, allowNull: false, defaultValue: 0 },
                sort_order: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
                business_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
                is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
                created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
                updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
            }
        );

        await queryInterface.addIndex({ tableName: 'directory_categories', schema: 'imperialpedia' }, ['parent_id']);
        await queryInterface.addIndex({ tableName: 'directory_categories', schema: 'imperialpedia' }, ['path']);
        await queryInterface.addIndex({ tableName: 'directory_categories', schema: 'imperialpedia' }, ['is_active', 'sort_order']);

        // Two children of the same parent must not share a display name.
        await queryInterface.sequelize.query(`
            CREATE UNIQUE INDEX directory_categories_parent_name_unique
                ON imperialpedia.directory_categories (
                    COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid),
                    lower(name)
                )
        `);
    },

    async down(queryInterface) {
        await queryInterface.dropTable({ tableName: 'directory_categories', schema: 'imperialpedia' });
    },
};
