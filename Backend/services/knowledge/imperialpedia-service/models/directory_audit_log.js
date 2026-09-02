module.exports = function (sequelize, DataTypes) {
    // Append-only record of the actions where "it just changed" is not an acceptable answer:
    // claim decisions, status changes, canonical-field overrides, verification changes.
    //
    // `before`/`after` hold ONLY the fields that changed, never whole records. An audit log
    // that copies every row becomes a second copy of the database — and a second place for
    // anything sensitive to leak from. Verification codes and documents never appear here.
    return sequelize.define('directory_audit_log', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        // 'system' for pipeline actions with no human actor.
        actor_id: { type: DataTypes.STRING(64), allowNull: true },
        actor_role: { type: DataTypes.STRING(32), allowNull: true },
        // Dotted action key: claim.approved, business.status_changed, ...
        action: { type: DataTypes.STRING(64), allowNull: false },
        entity_type: { type: DataTypes.STRING(48), allowNull: false },
        entity_id: { type: DataTypes.UUID, allowNull: true },
        before: { type: DataTypes.JSONB, allowNull: true },
        after: { type: DataTypes.JSONB, allowNull: true },
        reason: { type: DataTypes.STRING(500), allowNull: true },
    }, {
        tableName: 'directory_audit_log',
        schema: 'imperialpedia',
        // created_at only: an audit row is never updated, so an updated_at column would be a
        // permanently meaningless duplicate of it.
        timestamps: true,
        updatedAt: false,
        createdAt: 'created_at',
        underscored: true,
        indexes: [
            { fields: ['entity_type', 'entity_id', 'created_at'] },
            { fields: ['action', 'created_at'] },
        ],
    });
};
