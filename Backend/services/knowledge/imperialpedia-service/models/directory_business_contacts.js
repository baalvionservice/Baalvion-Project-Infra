const CONTACT_TYPES = ['phone', 'email', 'website', 'social'];

module.exports = function (sequelize, DataTypes) {
    // ADDITIONAL contact methods. The canonical business row keeps one phone/email/website
    // because that is what listing cards, dedup and structured data need; this table holds the
    // second branch line, the bookings address, and social profiles.
    //
    // `is_public` defaults to FALSE. A contact is private until something explicitly publishes
    // it — the opposite default would leak an internal address the first time one was stored.
    const Contact = sequelize.define('directory_business_contacts', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        business_id: { type: DataTypes.UUID, allowNull: false },
        contact_type: {
            type: DataTypes.STRING(16), allowNull: false,
            validate: { isIn: [CONTACT_TYPES] },
        },
        // For social contacts only. Never inferred from a URL pattern — an unrecognised host
        // is stored with a null platform rather than guessed at, because guessing here means
        // asserting a business has a profile it may not have.
        platform: { type: DataTypes.STRING(40), allowNull: true },
        value: { type: DataTypes.STRING(2048), allowNull: false },
        value_normalized: { type: DataTypes.STRING(64), allowNull: true },
        label: { type: DataTypes.STRING(120), allowNull: true },
        is_public: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        is_primary: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        source_layer: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'provider' },
        provider_id: { type: DataTypes.UUID, allowNull: true },
    }, {
        tableName: 'directory_business_contacts',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        scopes: { publicVisible: { where: { is_public: true } } },
        indexes: [{ fields: ['business_id', 'contact_type', 'is_public'] }],
    });
    Contact.CONTACT_TYPES = CONTACT_TYPES;
    return Contact;
};
