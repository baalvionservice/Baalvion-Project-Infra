module.exports = function (sequelize, DataTypes) {
    // One typed value per (business, definition). Which column is authoritative is decided by
    // the definition's `data_type` — see attributeService.readValue, which is the only place
    // that mapping lives.
    return sequelize.define('directory_business_attributes', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        business_id: { type: DataTypes.UUID, allowNull: false },
        definition_id: { type: DataTypes.UUID, allowNull: false },
        value_boolean: { type: DataTypes.BOOLEAN, allowNull: true },
        value_text: { type: DataTypes.STRING(500), allowNull: true },
        value_number: { type: DataTypes.DECIMAL(14, 4), allowNull: true },
        source_layer: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'provider' },
        provider_id: { type: DataTypes.UUID, allowNull: true },
    }, {
        tableName: 'directory_business_attributes',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        indexes: [{ fields: ['business_id'] }, { fields: ['definition_id'] }],
    });
};
