module.exports = function (sequelize, DataTypes) {
    // Unlimited-depth taxonomy (Restaurants > Indian Restaurants). Categories are data, not
    // hardcoded constants, so admins can extend the tree without a deploy.
    //
    // `path` / `depth` are maintained denormalisations of the ancestor chain — see
    // service/directory/categoryService.js. They turn "whole subtree" and "breadcrumb" from
    // recursive CTEs into a single indexed prefix scan.
    return sequelize.define('directory_categories', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        parent_id: { type: DataTypes.UUID, allowNull: true },
        name: { type: DataTypes.STRING(160), allowNull: false },
        slug: { type: DataTypes.STRING(180), allowNull: false, unique: true },
        description: { type: DataTypes.TEXT, allowNull: true },
        icon: { type: DataTypes.STRING(80), allowNull: true },
        path: { type: DataTypes.STRING(1024), allowNull: false, defaultValue: '' },
        depth: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 },
        sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        business_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        // Sitemap <lastmod>. Written only when the listings behind this page actually change
        // (service/directory/statsService.js) — never on a no-op rollup pass, so the
        // timestamp stays a signal rather than noise.
        listings_changed_at: { type: DataTypes.DATE, allowNull: true },
        is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    }, {
        tableName: 'directory_categories',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        scopes: { active: { where: { is_active: true } } },
        indexes: [
            { unique: true, fields: ['slug'] },
            { fields: ['parent_id'] },
            { fields: ['path'] },
            { fields: ['is_active', 'sort_order'] },
        ],
    });
};
