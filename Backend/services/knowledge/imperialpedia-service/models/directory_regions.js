module.exports = function (sequelize, DataTypes) {
    // State / province / territory / governorate / county / prefecture / ...
    // `type` is free-form text rather than an ENUM: administrative vocabulary varies per
    // country and an ENUM would force a migration on every new market.
    return sequelize.define('directory_regions', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        country_id: { type: DataTypes.UUID, allowNull: false },
        name: { type: DataTypes.STRING(160), allowNull: false },
        slug: { type: DataTypes.STRING(180), allowNull: false },
        type: { type: DataTypes.STRING(40), allowNull: true },
        code: { type: DataTypes.STRING(12), allowNull: true },
        business_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        // Sitemap <lastmod>. Written only when the listings behind this page actually change
        // (service/directory/statsService.js) — never on a no-op rollup pass, so the
        // timestamp stays a signal rather than noise.
        listings_changed_at: { type: DataTypes.DATE, allowNull: true },
        is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    }, {
        tableName: 'directory_regions',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        scopes: { active: { where: { is_active: true } } },
        indexes: [
            { unique: true, fields: ['country_id', 'slug'], name: 'directory_regions_country_slug_unique' },
            { fields: ['country_id', 'is_active'] },
        ],
    });
};
