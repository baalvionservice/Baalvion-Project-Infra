const SOURCE_STATUSES = ['active', 'missing_in_latest', 'withdrawn'];

module.exports = function (sequelize, DataTypes) {
    // One row per (provider, external_id). A canonical business may have several, which is
    // what lets Provider A, B and C describe the same real business without producing three
    // public listings — and without losing any provider's original values.
    //
    // The canonical directory_businesses row is a PROJECTION over these (see
    // conflictResolutionService). `field_values` is never rewritten by that projection.
    const BusinessSource = sequelize.define('directory_business_sources', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        business_id: { type: DataTypes.UUID, allowNull: false },
        provider_id: { type: DataTypes.UUID, allowNull: false },
        external_id: { type: DataTypes.STRING(255), allowNull: false },

        field_values: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
        raw_payload: { type: DataTypes.JSONB, allowNull: true },

        first_import_batch_id: { type: DataTypes.UUID, allowNull: true },
        last_import_batch_id: { type: DataTypes.UUID, allowNull: true },
        first_seen_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
        last_seen_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
        // Hash of field_values: an unchanged re-import is detected without diffing columns.
        content_hash: { type: DataTypes.STRING(64), allowNull: true },

        status: {
            type: DataTypes.STRING(24), allowNull: false, defaultValue: 'active',
            validate: { isIn: [SOURCE_STATUSES] },
        },
    }, {
        tableName: 'directory_business_sources',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        indexes: [
            { fields: ['business_id'] },
            { fields: ['provider_id', 'status'] },
            { fields: ['last_import_batch_id'] },
        ],
    });

    BusinessSource.STATUSES = SOURCE_STATUSES;
    return BusinessSource;
};
