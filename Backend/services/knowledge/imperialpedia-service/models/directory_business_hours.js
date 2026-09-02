module.exports = function (sequelize, DataTypes) {
    // One row per OPENING INTERVAL, not per day. "09:00-12:00, 13:00-17:00" is two rows —
    // the only shape that represents a split day without inventing a parsing convention.
    //
    // Three states must stay distinguishable, and conflating any two of them produces a page
    // that lies about a real business:
    //   * no rows for a day  -> unknown. We were never told. Render "not published".
    //   * is_closed = true   -> known closed.
    //   * an interval        -> known open, for that interval.
    const Hours = sequelize.define('directory_business_hours', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        business_id: { type: DataTypes.UUID, allowNull: false },
        // ISO-8601: 1 = Monday .. 7 = Sunday, matching Postgres ISODOW.
        day_of_week: { type: DataTypes.SMALLINT, allowNull: false, validate: { min: 1, max: 7 } },
        // Local wall-clock time in the business's own timezone (cities carry `timezone`).
        // Never an instant: "opens at 9" must not shift with daylight saving.
        opens_at: { type: DataTypes.TIME, allowNull: true },
        // closes_at < opens_at is a legitimate overnight span (22:00-02:00), not bad data.
        closes_at: { type: DataTypes.TIME, allowNull: true },
        is_closed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        is_24h: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        // Dated override of the weekly pattern (holiday hours, temporary closure).
        // NULL/NULL is the regular weekly schedule.
        valid_from: { type: DataTypes.DATEONLY, allowNull: true },
        valid_to: { type: DataTypes.DATEONLY, allowNull: true },
        label: { type: DataTypes.STRING(120), allowNull: true },
        source_layer: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'provider' },
        provider_id: { type: DataTypes.UUID, allowNull: true },
    }, {
        tableName: 'directory_business_hours',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        indexes: [{ fields: ['business_id', 'day_of_week'] }],
    });
    Hours.DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    return Hours;
};
