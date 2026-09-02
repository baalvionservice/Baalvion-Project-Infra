const RECORD_STATUSES = [
    'pending', 'processing', 'created', 'updated', 'imported',
    'skipped', 'failed', 'needs_review', 'duplicate',
];

module.exports = function (sequelize, DataTypes) {
    // Per-source-row outcome. raw_payload keeps the original row verbatim so a record that
    // failed on a mapping bug can be replayed after the fix without the source file.
    const Record = sequelize.define('directory_import_records', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        batch_id: { type: DataTypes.UUID, allowNull: false },
        row_number: { type: DataTypes.INTEGER, allowNull: false },
        external_id: { type: DataTypes.STRING(255), allowNull: true },
        raw_payload: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
        status: {
            type: DataTypes.STRING(32),
            allowNull: false,
            defaultValue: 'pending',
            validate: { isIn: [RECORD_STATUSES] },
        },
        // Machine-readable classification alongside the human-readable error_message, so
        // failures can be counted and filtered without string matching.
        failure_code: { type: DataTypes.STRING(48), allowNull: true },
        // The record as the pipeline understood it — the audit link between raw_payload and
        // the business row it became.
        normalized_payload: { type: DataTypes.JSONB, allowNull: true },
        business_id: { type: DataTypes.UUID, allowNull: true },
        error_message: { type: DataTypes.TEXT, allowNull: true },
        attempts: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 },
    }, {
        tableName: 'directory_import_records',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        indexes: [{ fields: ['batch_id', 'status'] }],
    });
    Record.STATUSES = RECORD_STATUSES;
    return Record;
};
