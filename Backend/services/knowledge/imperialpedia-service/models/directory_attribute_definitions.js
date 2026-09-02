const DATA_TYPES = ['boolean', 'text', 'number', 'enum'];

module.exports = function (sequelize, DataTypes) {
    // The controlled vocabulary for business attributes.
    //
    // This table is what keeps attributes from becoming either of the two failure modes: a
    // wall of nullable columns (a migration per attribute) or a free JSON blob (unqueryable,
    // untyped, unvalidatable). Adding "outdoor_seating" is an INSERT here; its VALUES land in
    // the typed column matching `data_type`, so a boolean filter stays an indexed boolean.
    const Definition = sequelize.define('directory_attribute_definitions', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        key: { type: DataTypes.STRING(80), allowNull: false, unique: true },
        label: { type: DataTypes.STRING(160), allowNull: false },
        data_type: {
            type: DataTypes.STRING(16), allowNull: false, defaultValue: 'boolean',
            validate: { isIn: [DATA_TYPES] },
        },
        // Only meaningful for data_type = 'enum'; the writer rejects values outside it.
        allowed_values: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
        group_name: { type: DataTypes.STRING(80), allowNull: true },
        // Set deliberately: "filterable" implies a supported query and an index, not a label.
        is_filterable: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        // Null = applies to every category; set to scope an attribute to one subtree.
        category_id: { type: DataTypes.UUID, allowNull: true },
        sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    }, {
        tableName: 'directory_attribute_definitions',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        scopes: { active: { where: { is_active: true } } },
        indexes: [{ unique: true, fields: ['key'] }, { fields: ['is_active', 'sort_order'] }],
    });
    Definition.DATA_TYPES = DATA_TYPES;
    return Definition;
};
