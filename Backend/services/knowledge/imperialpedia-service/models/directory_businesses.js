const BUSINESS_STATUSES = ['draft', 'active', 'inactive', 'closed', 'duplicate'];
const VERIFICATION_STATUSES = ['unverified', 'pending', 'verified'];

module.exports = function (sequelize, DataTypes) {
    // The core directory entity. Intentionally narrow — hours, images, social links, services,
    // attributes, contacts, reviews and claims each belong in their own table when built.
    //
    // *_normalized and website_domain are derived dedup keys written by
    // service/directory/normalizationService.js. They are never rendered to users.
    const Business = sequelize.define('directory_businesses', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        name: { type: DataTypes.STRING(255), allowNull: false },
        slug: { type: DataTypes.STRING(280), allowNull: false },
        legal_name: { type: DataTypes.STRING(255), allowNull: true },
        description: { type: DataTypes.TEXT, allowNull: true },
        short_description: { type: DataTypes.STRING(320), allowNull: true },

        website: { type: DataTypes.STRING(2048), allowNull: true },
        email: { type: DataTypes.STRING(320), allowNull: true },
        phone: { type: DataTypes.STRING(40), allowNull: true },
        phone_normalized: { type: DataTypes.STRING(24), allowNull: true },

        address_line_1: { type: DataTypes.STRING(255), allowNull: true },
        address_line_2: { type: DataTypes.STRING(255), allowNull: true },
        postal_code: { type: DataTypes.STRING(24), allowNull: true },

        country_id: { type: DataTypes.UUID, allowNull: false },
        region_id: { type: DataTypes.UUID, allowNull: true },
        city_id: { type: DataTypes.UUID, allowNull: true },
        locality_id: { type: DataTypes.UUID, allowNull: true },

        latitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
        longitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },

        status: {
            type: DataTypes.ENUM(...BUSINESS_STATUSES),
            allowNull: false,
            defaultValue: 'draft',
            validate: { isIn: [BUSINESS_STATUSES] },
        },
        verification_status: {
            type: DataTypes.ENUM(...VERIFICATION_STATUSES),
            allowNull: false,
            defaultValue: 'unverified',
            validate: { isIn: [VERIFICATION_STATUSES] },
        },

        // source_type = the FORMAT the row arrived in (csv/json/api).
        // source_provider = WHO supplied it. Together with source_reference the provider is
        // what makes the idempotency key unique across datasets.
        source_type: { type: DataTypes.STRING(40), allowNull: true },
        source_provider: { type: DataTypes.STRING(80), allowNull: true },
        // Winner of the field-conflict contest. The full provenance lives in
        // directory_business_sources; this is the denormalised pointer used for licence
        // filtering on hot listing queries.
        primary_provider_id: { type: DataTypes.UUID, allowNull: true },
        source_reference: { type: DataTypes.STRING(255), allowNull: true },

        claimed_at: { type: DataTypes.DATE, allowNull: true },
        verified_at: { type: DataTypes.DATE, allowNull: true },

        name_normalized: { type: DataTypes.STRING(255), allowNull: true },
        website_domain: { type: DataTypes.STRING(255), allowNull: true },
        completeness_score: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 },
        duplicate_of_id: { type: DataTypes.UUID, allowNull: true },
        // Which layer supplied each canonical field, written by the projection
        // (conflictResolutionService). Lets an admin answer "where did this phone number come
        // from?" without re-running the resolver.
        field_provenance: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
        // Distinct from completeness_score, which counts populated FIELDS. Quality also
        // accounts for HOW the record resolved and what may be done with it: geography
        // confidence, category mapping, licence, duplicate state. See qualityService.
        quality_score: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 },
        // The reasons behind the number, so a rejection is explainable later without
        // re-running the scorer against data that may since have changed.
        quality_flags: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
        // exact | alias | provider_mapping | coordinate | fuzzy | unresolved
        geography_confidence: { type: DataTypes.STRING(24), allowNull: true },
        last_import_batch_id: { type: DataTypes.UUID, allowNull: true },
        // Presentation chosen by a VERIFIED OWNER, never by a provider. Contrast-checked at
        // render time — an unreadable value is ignored rather than displayed.
        owner_accent_color: { type: DataTypes.STRING(7), allowNull: true },
        // Denormalised pointer to the approved ownership claim, so a listing page can show
        // "claimed" without joining the claims table on every render.
        claimed_by_claim_id: { type: DataTypes.UUID, allowNull: true },
    }, {
        tableName: 'directory_businesses',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        scopes: {
            // The only scope public controllers may use. 'duplicate' and 'draft' rows must
            // never reach a public listing or a sitemap.
            published: { where: { status: 'active' } },
        },
        indexes: [
            { fields: ['city_id', 'status'] },
            { fields: ['region_id', 'status'] },
            { fields: ['country_id', 'status'] },
            { fields: ['locality_id', 'status'] },
            { fields: ['phone_normalized'] },
            { fields: ['website_domain'] },
            { fields: ['name_normalized', 'city_id'] },
        ],
    });

    Business.STATUSES = BUSINESS_STATUSES;
    Business.VERIFICATION_STATUSES = VERIFICATION_STATUSES;
    return Business;
};
