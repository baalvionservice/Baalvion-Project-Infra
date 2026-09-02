module.exports = function (sequelize, DataTypes) {
    // Review queue for suspected duplicate pairs. Nothing here is merged automatically below
    // the high-confidence threshold — banding lives in service/directory/duplicateDetectionService.js
    // so thresholds can be retuned without a migration.
    return sequelize.define('directory_duplicate_candidates', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        business_id: { type: DataTypes.UUID, allowNull: false },
        candidate_id: { type: DataTypes.UUID, allowNull: false },
        confidence: { type: DataTypes.DECIMAL(4, 3), allowNull: false },
        signals: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
        status: {
            type: DataTypes.ENUM('pending', 'merged', 'rejected', 'ignored'),
            allowNull: false,
            defaultValue: 'pending',
        },
        reviewed_by: { type: DataTypes.STRING(64), allowNull: true },
        reviewed_at: { type: DataTypes.DATE, allowNull: true },
    }, {
        tableName: 'directory_duplicate_candidates',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        indexes: [{ fields: ['status', 'confidence'] }],
    });
};
