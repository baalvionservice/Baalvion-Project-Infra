const MAPPING_STATUSES = ['pending', 'mapped', 'ignored'];

module.exports = function (sequelize, DataTypes) {
    // Provider taxonomy -> our taxonomy. Explicit rows only: an import can never invent
    // categories, so a messy provider feed cannot spawn thousands of junk category pages.
    // Unmapped values accumulate here with an occurrence count so the most common ones get
    // mapped first.
    const CategoryMapping = sequelize.define('directory_category_mappings', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        source_provider: { type: DataTypes.STRING(80), allowNull: false },
        source_value: { type: DataTypes.STRING(255), allowNull: false },
        source_value_normalized: { type: DataTypes.STRING(255), allowNull: false },
        category_id: { type: DataTypes.UUID, allowNull: true },
        status: {
            type: DataTypes.STRING(16), allowNull: false, defaultValue: 'pending',
            validate: { isIn: [MAPPING_STATUSES] },
        },
        occurrences: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        reviewed_by: { type: DataTypes.STRING(64), allowNull: true },
    }, {
        tableName: 'directory_category_mappings',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        indexes: [{ fields: ['status'] }],
    });
    CategoryMapping.STATUSES = MAPPING_STATUSES;
    return CategoryMapping;
};
