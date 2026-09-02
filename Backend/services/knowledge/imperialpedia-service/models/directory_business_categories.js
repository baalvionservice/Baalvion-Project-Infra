module.exports = function (sequelize, DataTypes) {
    // Many-to-many pivot. Composite PK (business_id, category_id) prevents duplicate pairs;
    // a partial unique index in the migration enforces at most one is_primary row per business.
    return sequelize.define('directory_business_categories', {
        business_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
        category_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
        is_primary: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    }, {
        tableName: 'directory_business_categories',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        indexes: [{ fields: ['category_id', 'business_id'] }],
    });
};
