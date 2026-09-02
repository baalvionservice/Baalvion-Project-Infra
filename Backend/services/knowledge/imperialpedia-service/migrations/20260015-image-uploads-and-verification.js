'use strict';

// Owner image uploads (quarantine + moderation) and claim verification delivery.
//
// Deliberately EXTENDS the existing tables rather than adding parallel ones. The image state
// machine already exists as `directory_business_images.status`
// (pending | active | rejected | removed) and an uploaded image is simply one that enters at
// `pending`. Introducing a second `moderation_status` column beside it would create two
// sources of truth for one question — "may the public see this?" — and the first bug would be
// a row where they disagree.
//
// The keys are the substantive change. An uploaded file now has up to three storage objects,
// and they are addressed separately because they have different visibility:
//
//   quarantine_key — the ORIGINAL bytes, never publicly reachable
//   storage_key    — the normalised derivative, published only after approval
//   thumbnail_key  — a small derivative, same visibility as the public one
//
// Keeping the original out of the public bucket is what makes "approved" a real gate rather
// than a flag on an already-reachable file.

module.exports = {
    async up(queryInterface, Sequelize) {
        const schema = 'imperialpedia';
        const images = { tableName: 'directory_business_images', schema };
        const claims = { tableName: 'directory_business_claims', schema };

        // --- image upload + moderation --------------------------------------------------
        const imageColumns = {
            // Who uploaded it. The auth-service user id from the token's `sub`; this service
            // has no users table, so it is an opaque reference and never a foreign key.
            uploaded_by_user_id: { type: Sequelize.STRING(64), allowNull: true },
            // The approved claim that authorised the upload. Records WHY this user was allowed
            // to add media to this business, which a bare user id cannot.
            claim_id: {
                type: Sequelize.UUID, allowNull: true,
                references: { model: claims, key: 'id' }, onDelete: 'SET NULL',
            },
            // Original bytes, in the quarantine subtree. Retained after approval as the
            // provenance record — the published image is a derivative, and without the
            // original there is no way to re-derive it or answer a later dispute.
            quarantine_key: { type: Sequelize.STRING(512), allowNull: true },
            thumbnail_key: { type: Sequelize.STRING(512), allowNull: true },
            // Which driver holds these keys, so a later migration between backends can tell
            // which rows have moved. A key is meaningless without knowing its store.
            storage_provider: { type: Sequelize.STRING(24), allowNull: true },
            byte_size: { type: Sequelize.INTEGER, allowNull: true },
            // The type detected from the file's own MAGIC BYTES, not the declared one. Kept
            // separate from `mime_type` precisely so a lie can be seen after the fact.
            detected_type: { type: Sequelize.STRING(24), allowNull: true },
            // Sanitised for display only. Never used to build a storage key — a user-supplied
            // filename in a path is a traversal waiting to happen.
            original_filename: { type: Sequelize.STRING(255), allowNull: true },
            moderated_by: { type: Sequelize.STRING(64), allowNull: true },
            moderated_at: { type: Sequelize.DATE, allowNull: true },
            rejection_reason: { type: Sequelize.STRING(500), allowNull: true },
        };
        for (const [name, spec] of Object.entries(imageColumns)) {
            await queryInterface.addColumn(images, name, spec);
        }

        // The moderation queue reads exactly this: pending images, oldest first.
        await queryInterface.sequelize.query(`
            CREATE INDEX IF NOT EXISTS directory_business_images_moderation_idx
                ON ${schema}.directory_business_images (created_at)
                WHERE status = 'pending'
        `);
        // Stops the same file being uploaded twice to one business. Partial, because a
        // rejected or removed row should not block a later legitimate re-upload.
        await queryInterface.sequelize.query(`
            CREATE UNIQUE INDEX IF NOT EXISTS directory_business_images_content_unique
                ON ${schema}.directory_business_images (business_id, content_hash)
                WHERE content_hash IS NOT NULL AND status IN ('pending', 'active')
        `);

        // --- verification delivery --------------------------------------------------------
        //
        // These live on the claim rather than in a separate deliveries table: a claim has at
        // most one live challenge at a time (a resend REPLACES the previous one), so a child
        // table would only ever hold a row that must be kept in step with the parent.
        const claimColumns = {
            // Wrong guesses against the CURRENT challenge. Reset on each new send, so a
            // legitimate resend is not punished for an earlier typo.
            verification_attempts: { type: Sequelize.SMALLINT, allowNull: false, defaultValue: 0 },
            // Total sends ever, and the window they are counted in — the resend rate limit.
            verification_sends: { type: Sequelize.SMALLINT, allowNull: false, defaultValue: 0 },
            verification_last_sent_at: { type: Sequelize.DATE, allowNull: true },
            verification_window_started_at: { type: Sequelize.DATE, allowNull: true },
            // MASKED destination, for display and audit: "m***@example.com". The full address
            // is never stored here — it is resolved from the business record at send time, so
            // a claimant cannot nominate an arbitrary destination and this table never becomes
            // a second copy of contact data.
            verification_destination_masked: { type: Sequelize.STRING(120), allowNull: true },
            // 'email' | 'sms' — the channel actually used, which can differ from the method if
            // an operator reconfigures the provider between sends.
            verification_channel: { type: Sequelize.STRING(16), allowNull: true },
            // Set when a send failed, so "we never sent it" is distinguishable from "we sent it
            // and they never answered". Never contains provider credentials.
            verification_last_error: { type: Sequelize.STRING(255), allowNull: true },
        };
        for (const [name, spec] of Object.entries(claimColumns)) {
            await queryInterface.addColumn(claims, name, spec);
        }
    },

    async down(queryInterface) {
        const schema = 'imperialpedia';
        const images = { tableName: 'directory_business_images', schema };
        const claims = { tableName: 'directory_business_claims', schema };

        await queryInterface.sequelize.query(`DROP INDEX IF EXISTS ${schema}.directory_business_images_content_unique`);
        await queryInterface.sequelize.query(`DROP INDEX IF EXISTS ${schema}.directory_business_images_moderation_idx`);

        for (const name of ['rejection_reason', 'moderated_at', 'moderated_by', 'original_filename',
            'detected_type', 'byte_size', 'storage_provider', 'thumbnail_key', 'quarantine_key',
            'claim_id', 'uploaded_by_user_id']) {
            await queryInterface.removeColumn(images, name);
        }
        for (const name of ['verification_last_error', 'verification_channel',
            'verification_destination_masked', 'verification_window_started_at',
            'verification_last_sent_at', 'verification_sends', 'verification_attempts']) {
            await queryInterface.removeColumn(claims, name);
        }
    },
};
