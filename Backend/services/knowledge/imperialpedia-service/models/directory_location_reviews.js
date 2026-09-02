const REVIEW_STATUSES = ['pending', 'approved', 'rejected', 'ignored'];

module.exports = function (sequelize, DataTypes) {
    // Ambiguous or low-confidence location matches land here instead of being guessed into
    // production. "Springfield" with six candidates must never silently become one of them.
    const LocationReview = sequelize.define('directory_location_reviews', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        import_batch_id: { type: DataTypes.UUID, allowNull: false },
        import_record_id: { type: DataTypes.UUID, allowNull: true },

        // Verbatim provider strings, kept for audit — never overwritten by a resolution.
        source_country: { type: DataTypes.STRING(200), allowNull: true },
        source_region: { type: DataTypes.STRING(200), allowNull: true },
        source_city: { type: DataTypes.STRING(200), allowNull: true },
        source_locality: { type: DataTypes.STRING(200), allowNull: true },

        candidate_country_id: { type: DataTypes.UUID, allowNull: true },
        candidate_region_id: { type: DataTypes.UUID, allowNull: true },
        candidate_city_id: { type: DataTypes.UUID, allowNull: true },
        // [{ cityId, cityName, regionName, score }] — the runners-up, so a reviewer can see
        // why this was ambiguous rather than being shown one suggestion with no context.
        alternatives: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },

        confidence_score: { type: DataTypes.DECIMAL(4, 3), allowNull: false, defaultValue: 0 },
        reason: { type: DataTypes.STRING(255), allowNull: true },
        status: {
            type: DataTypes.STRING(16), allowNull: false, defaultValue: 'pending',
            validate: { isIn: [REVIEW_STATUSES] },
        },
        reviewed_by: { type: DataTypes.STRING(64), allowNull: true },
        reviewed_at: { type: DataTypes.DATE, allowNull: true },
    }, {
        tableName: 'directory_location_reviews',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        indexes: [{ fields: ['import_batch_id', 'status'] }, { fields: ['status', 'confidence_score'] }],
    });
    LocationReview.STATUSES = REVIEW_STATUSES;
    return LocationReview;
};
