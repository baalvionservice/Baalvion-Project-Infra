const IMAGE_STATUSES = ['pending', 'active', 'rejected', 'removed'];

module.exports = function (sequelize, DataTypes) {
    // Provenance is not decoration here. Provider-supplied media and owner-uploaded media have
    // different licences and different deletion rights, so `source_layer` decides who may
    // touch a row — a claimed owner cannot silently replace a provider's licensed photograph.
    const Image = sequelize.define('directory_business_images', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        business_id: { type: DataTypes.UUID, allowNull: false },
        // Validated and host-allow-listed by service/directory/imageService.js before insert.
        url: { type: DataTypes.STRING(2048), allowNull: false },
        // Present only for files WE store. Its absence is what marks an image as remote and
        // therefore not ours to delete.
        storage_key: { type: DataTypes.STRING(512), allowNull: true },
        alt_text: { type: DataTypes.STRING(320), allowNull: true },
        caption: { type: DataTypes.STRING(500), allowNull: true },
        position: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        is_primary: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        // Owner uploads land as 'pending': an unreviewed image must not reach a public page.
        status: {
            type: DataTypes.STRING(16), allowNull: false, defaultValue: 'active',
            validate: { isIn: [IMAGE_STATUSES] },
        },
        // Intrinsic size, so the page can reserve space and avoid layout shift. Nullable
        // because a provider may not state it — the renderer falls back to an aspect ratio box.
        width: { type: DataTypes.INTEGER, allowNull: true },
        height: { type: DataTypes.INTEGER, allowNull: true },
        mime_type: { type: DataTypes.STRING(80), allowNull: true },
        content_hash: { type: DataTypes.STRING(64), allowNull: true },
        source_layer: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'provider' },
        provider_id: { type: DataTypes.UUID, allowNull: true },

        // --- owner uploads -------------------------------------------------------------
        // auth-service user id from the token's `sub`; opaque, never a foreign key.
        uploaded_by_user_id: { type: DataTypes.STRING(64), allowNull: true },
        // The approved claim that authorised this upload — records WHY the user was allowed
        // to add media here, which a bare user id cannot.
        claim_id: { type: DataTypes.UUID, allowNull: true },
        // The ORIGINAL bytes, always in the quarantine subtree and never published. Retained
        // after approval as the provenance record: the public image is a derivative.
        quarantine_key: { type: DataTypes.STRING(512), allowNull: true },
        thumbnail_key: { type: DataTypes.STRING(512), allowNull: true },
        storage_provider: { type: DataTypes.STRING(24), allowNull: true },
        byte_size: { type: DataTypes.INTEGER, allowNull: true },
        // Type read from the file's own MAGIC BYTES. Deliberately separate from `mime_type`
        // so a declared-vs-actual mismatch stays visible after the fact.
        detected_type: { type: DataTypes.STRING(24), allowNull: true },
        // Display only. Never used to build a storage key.
        original_filename: { type: DataTypes.STRING(255), allowNull: true },
        moderated_by: { type: DataTypes.STRING(64), allowNull: true },
        moderated_at: { type: DataTypes.DATE, allowNull: true },
        rejection_reason: { type: DataTypes.STRING(500), allowNull: true },
    }, {
        tableName: 'directory_business_images',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        scopes: { publicVisible: { where: { status: 'active' } } },
        indexes: [{ fields: ['business_id', 'status', 'position'] }],
    });
    Image.STATUSES = IMAGE_STATUSES;
    return Image;
};
