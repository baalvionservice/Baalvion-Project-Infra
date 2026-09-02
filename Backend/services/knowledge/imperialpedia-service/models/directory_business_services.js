module.exports = function (sequelize, DataTypes) {
    // Services are DATA, never code. "dine-in", "implants" and "arbitration" are the same kind
    // of row; nothing here knows what a restaurant is. `category_id` is the hook for a future
    // category-specific controlled list, and stays null for free-form services until then.
    return sequelize.define('directory_business_services', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        business_id: { type: DataTypes.UUID, allowNull: false },
        name: { type: DataTypes.STRING(160), allowNull: false },
        // Unique per business: makes a service addressable and an upsert idempotent, which the
        // importer needs so a re-import does not duplicate every service on every pass.
        slug: { type: DataTypes.STRING(180), allowNull: false },
        description: { type: DataTypes.TEXT, allowNull: true },
        category_id: { type: DataTypes.UUID, allowNull: true },
        position: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        source_layer: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'provider' },
        provider_id: { type: DataTypes.UUID, allowNull: true },
    }, {
        tableName: 'directory_business_services',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        indexes: [{ fields: ['business_id', 'position'] }],
    });
};
