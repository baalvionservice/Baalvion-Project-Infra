module.exports = function (sequelize, DataTypes) {
    // region_id is nullable — city-states and small countries have no intermediate division.
    return sequelize.define('directory_cities', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        country_id: { type: DataTypes.UUID, allowNull: false },
        region_id: { type: DataTypes.UUID, allowNull: true },
        name: { type: DataTypes.STRING(160), allowNull: false },
        slug: { type: DataTypes.STRING(180), allowNull: false },
        latitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
        longitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
        population: { type: DataTypes.INTEGER, allowNull: true },
        timezone: { type: DataTypes.STRING(64), allowNull: true },
        business_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        // Sitemap <lastmod>. Written only when the listings behind this page actually change
        // (service/directory/statsService.js) — never on a no-op rollup pass, so the
        // timestamp stays a signal rather than noise.
        listings_changed_at: { type: DataTypes.DATE, allowNull: true },
        is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    }, {
        tableName: 'directory_cities',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        scopes: { active: { where: { is_active: true } } },
        indexes: [
            { fields: ['country_id', 'is_active'] },
            { fields: ['region_id', 'is_active'] },
            { fields: ['latitude', 'longitude'] },
        ],
    });
};
