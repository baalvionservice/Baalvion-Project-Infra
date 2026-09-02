module.exports = function (sequelize, DataTypes) {
    // Top of the directory geography spine. `business_count` is a worker-maintained rollup —
    // see service/directory/statsService.js; never COUNT(*) a 100M-row child table per request.
    return sequelize.define('directory_countries', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        name: { type: DataTypes.STRING(120), allowNull: false },
        official_name: { type: DataTypes.STRING(200), allowNull: true },
        iso2: { type: DataTypes.CHAR(2), allowNull: false, unique: true },
        iso3: { type: DataTypes.CHAR(3), allowNull: false, unique: true },
        numeric_code: { type: DataTypes.CHAR(3), allowNull: true },
        slug: { type: DataTypes.STRING(140), allowNull: false, unique: true },
        phone_code: { type: DataTypes.STRING(8), allowNull: true },
        currency_code: { type: DataTypes.CHAR(3), allowNull: true },
        currency_name: { type: DataTypes.STRING(80), allowNull: true },
        default_locale: { type: DataTypes.STRING(12), allowNull: true },
        business_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        // Sitemap <lastmod>. Written only when the listings behind this page actually change
        // (service/directory/statsService.js) — never on a no-op rollup pass, so the
        // timestamp stays a signal rather than noise.
        listings_changed_at: { type: DataTypes.DATE, allowNull: true },
        is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    }, {
        tableName: 'directory_countries',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        scopes: { active: { where: { is_active: true } } },
        indexes: [{ unique: true, fields: ['slug'] }, { fields: ['is_active'] }],
    });
};
