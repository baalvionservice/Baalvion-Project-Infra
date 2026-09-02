module.exports = function (sequelize, DataTypes) {
    // The mechanism that makes claimed data reversible BY CONSTRUCTION.
    //
    // A verified owner's correction is stored here as its own layer, and the precedence engine
    // consults it ahead of every provider. Nothing in directory_business_sources is written,
    // so a provider's original statement is never lost — revoking a claim deactivates these
    // rows and re-projects, and the provider value reappears because it never went anywhere.
    //
    // Rows are DEACTIVATED, never deleted, so what an owner asserted outlives the claim.
    return sequelize.define('directory_business_field_overrides', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        business_id: { type: DataTypes.UUID, allowNull: false },
        claim_id: { type: DataTypes.UUID, allowNull: true },
        field: { type: DataTypes.STRING(64), allowNull: false },
        value: { type: DataTypes.TEXT, allowNull: true },
        // What the canonical row held when this was applied. Informational only — restoration
        // works by re-projecting from sources, not by replaying this — but it lets an audit be
        // answered without reconstructing history.
        previous_value: { type: DataTypes.TEXT, allowNull: true },
        source_layer: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'owner' },
        set_by_user_id: { type: DataTypes.STRING(64), allowNull: true },
        is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
        deactivated_at: { type: DataTypes.DATE, allowNull: true },
    }, {
        tableName: 'directory_business_field_overrides',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        scopes: { active: { where: { is_active: true } } },
        indexes: [{ fields: ['business_id', 'is_active'] }],
    });
};
