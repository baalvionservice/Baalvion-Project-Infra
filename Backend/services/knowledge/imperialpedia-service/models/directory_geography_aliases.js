const ENTITY_TYPES = ['country', 'region', 'city', 'locality'];
// How the mapping came to exist. Every value here represents a HUMAN decision — there is
// deliberately no 'auto' or 'inferred': an importer that could mint its own aliases would
// quietly turn every misspelling into canonical geography.
const SOURCES = ['manual', 'review_approval', 'seed'];

module.exports = function (sequelize, DataTypes) {
    // Explicit, attributable geography mappings: "CA" -> California, "Bombay" -> Mumbai.
    //
    // The alias layer is what lets a provider's spelling resolve without creating a new city
    // row, and its absence is why unknown places must go to review instead. Scope matters:
    // a NULL provider_id is a global alias, while a set one confines the mapping to a single
    // dataset — because "CA" means California in one feed and Canada in another.
    const Alias = sequelize.define('directory_geography_aliases', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        entity_type: {
            type: DataTypes.STRING(16), allowNull: false, validate: { isIn: [ENTITY_TYPES] },
        },
        entity_id: { type: DataTypes.UUID, allowNull: false },
        alias: { type: DataTypes.STRING(200), allowNull: false },
        // Lookup key. Written by geographyAliasService so the normalisation used to store an
        // alias is byte-identical to the one used to find it.
        alias_normalized: { type: DataTypes.STRING(200), allowNull: false },
        provider_id: { type: DataTypes.UUID, allowNull: true },
        // Disambiguates an alias that is only valid inside a parent — a city name that means
        // one place in Texas and another in California.
        parent_country_id: { type: DataTypes.UUID, allowNull: true },
        parent_region_id: { type: DataTypes.UUID, allowNull: true },
        created_by: { type: DataTypes.STRING(64), allowNull: true },
        source: {
            type: DataTypes.STRING(24), allowNull: false, defaultValue: 'manual',
            validate: { isIn: [SOURCES] },
        },
        notes: { type: DataTypes.TEXT, allowNull: true },
        is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    }, {
        tableName: 'directory_geography_aliases',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        scopes: { active: { where: { is_active: true } } },
        indexes: [{ fields: ['entity_type', 'alias_normalized'] }],
    });
    Alias.ENTITY_TYPES = ENTITY_TYPES;
    Alias.SOURCES = SOURCES;
    return Alias;
};
