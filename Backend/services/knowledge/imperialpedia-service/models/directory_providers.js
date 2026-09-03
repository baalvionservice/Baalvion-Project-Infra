const UPDATE_STRATEGIES = ['incremental', 'snapshot'];

// Licence permissions default to FALSE everywhere. A provider grants nothing until an admin
// explicitly records it — the system must never infer or fabricate a licence.
const LICENCE_FLAGS = ['can_import', 'can_store', 'can_display', 'can_public_serve', 'can_index'];

module.exports = function (sequelize, DataTypes) {
    // A provider is a ROW, not code. Field mapping, category mapping, identity strategy,
    // priority and licence permissions all live here, so adding provider #100 is a database
    // insert rather than a change to the importer.
    const Provider = sequelize.define('directory_providers', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        provider_key: { type: DataTypes.STRING(80), allowNull: false, unique: true },
        name: { type: DataTypes.STRING(160), allowNull: false },
        source_type: { type: DataTypes.STRING(40), allowNull: false, defaultValue: 'csv' },
        adapter: { type: DataTypes.STRING(40), allowNull: true },

        enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        // Higher wins a field conflict. Admin-tunable; never hardcoded in business logic.
        priority: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 50 },

        identity_field: { type: DataTypes.STRING(120), allowNull: false, defaultValue: 'external_id' },
        update_strategy: {
            type: DataTypes.STRING(24), allowNull: false, defaultValue: 'incremental',
            validate: { isIn: [UPDATE_STRATEGIES] },
        },

        field_mapping: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
        category_mapping: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
        location_rules: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
        adapter_options: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },

        can_import: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        can_store: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        can_display: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        can_public_serve: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        can_index: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },

        // OBLIGATIONS, as opposed to the permissions above. The flags above answer "may we
        // show this?"; these answer "what does showing it commit us to?". A share-alike source
        // (ODbL, notably OpenStreetMap) can be perfectly displayable and still be unsafe to
        // MERGE, because merging field-by-field into one canonical row is what produces a
        // Derivative Database and pulls the obligation onto everything it touched.
        requires_share_alike: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        can_merge_into_canonical: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
        licence_obligations: { type: DataTypes.TEXT, allowNull: true },
        attribution_required: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        attribution_text: { type: DataTypes.STRING(500), allowNull: true },
        license_name: { type: DataTypes.STRING(160), allowNull: true },
        license_url: { type: DataTypes.STRING(2048), allowNull: true },
        license_version: { type: DataTypes.STRING(40), allowNull: true },
        license_verified_at: { type: DataTypes.DATE, allowNull: true },
        license_verified_by: { type: DataTypes.STRING(64), allowNull: true },
        notes: { type: DataTypes.TEXT, allowNull: true },

        business_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        last_import_at: { type: DataTypes.DATE, allowNull: true },
    }, {
        tableName: 'directory_providers',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        scopes: { enabled: { where: { enabled: true } } },
        indexes: [{ unique: true, fields: ['provider_key'] }, { fields: ['enabled'] }, { fields: ['priority'] }],
    });

    Provider.UPDATE_STRATEGIES = UPDATE_STRATEGIES;
    Provider.LICENCE_FLAGS = LICENCE_FLAGS;
    return Provider;
};
