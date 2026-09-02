const CLAIM_STATUSES = ['pending', 'approved', 'rejected', 'cancelled', 'revoked'];

// How ownership is proven. Every one of these requires evidence the claimant could not obtain
// merely by READING the public listing — knowing a business's name, phone, address or website
// is not proof of anything, because the directory itself published all four.
const VERIFICATION_METHODS = [
    // A one-time code sent to an address at the business's own verified domain.
    'email_domain',
    // A one-time code delivered to the listed phone number.
    'phone_code',
    // Registration papers etc., reviewed by a human. The documents are NOT stored here.
    'document_review',
    // The source provider confirms the relationship through its own channel.
    'provider_assisted',
    // A reviewer confirmed ownership out of band and recorded how.
    'manual_review',
];

module.exports = function (sequelize, DataTypes) {
    // Ownership claims. Nothing here is ever auto-approved: `status` starts 'pending' and only
    // a reviewer action moves it, which is why approval carries a reviewer id and a timestamp.
    //
    // What is deliberately ABSENT is as important as what is present: no documents, no codes,
    // no identity papers. `verification_reference` holds a non-sensitive pointer (a masked
    // address, the domain checked, a ticket id) and `verification_token_hash` holds a hash —
    // so a leak of this table does not let anyone complete a pending verification.
    const Claim = sequelize.define('directory_business_claims', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        business_id: { type: DataTypes.UUID, allowNull: false },
        // auth-service user id from the token's `sub`. This service has no users table —
        // identity is external, so this is an opaque reference, never a foreign key.
        claimant_user_id: { type: DataTypes.STRING(64), allowNull: false },
        status: {
            type: DataTypes.STRING(16), allowNull: false, defaultValue: 'pending',
            validate: { isIn: [CLAIM_STATUSES] },
        },
        verification_method: {
            type: DataTypes.STRING(32), allowNull: false,
            validate: { isIn: [VERIFICATION_METHODS] },
        },
        verification_reference: { type: DataTypes.STRING(255), allowNull: true },
        verification_token_hash: { type: DataTypes.STRING(64), allowNull: true },
        verification_expires_at: { type: DataTypes.DATE, allowNull: true },
        verification_completed_at: { type: DataTypes.DATE, allowNull: true },
        claimant_note: { type: DataTypes.TEXT, allowNull: true },
        rejection_reason: { type: DataTypes.STRING(500), allowNull: true },
        reviewer_id: { type: DataTypes.STRING(64), allowNull: true },
        reviewer_note: { type: DataTypes.TEXT, allowNull: true },
        // --- delivery + rate limiting ----------------------------------------------------
        // Wrong guesses against the CURRENT challenge; reset on each new send so a legitimate
        // resend is not punished for an earlier typo.
        verification_attempts: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 },
        verification_sends: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 },
        verification_last_sent_at: { type: DataTypes.DATE, allowNull: true },
        verification_window_started_at: { type: DataTypes.DATE, allowNull: true },
        // MASKED destination only ("m***@example.com"). The real address is resolved from the
        // business record at send time, so this table never becomes a second copy of contact
        // data and a claimant can never nominate their own destination.
        verification_destination_masked: { type: DataTypes.STRING(120), allowNull: true },
        verification_channel: { type: DataTypes.STRING(16), allowNull: true },
        // Distinguishes "we never managed to send it" from "we sent it and nobody answered".
        // Never contains provider credentials.
        verification_last_error: { type: DataTypes.STRING(255), allowNull: true },

        submitted_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
        reviewed_at: { type: DataTypes.DATE, allowNull: true },
        revoked_at: { type: DataTypes.DATE, allowNull: true },
    }, {
        tableName: 'directory_business_claims',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
        scopes: {
            live: { where: { status: ['pending', 'approved'] } },
        },
        indexes: [
            { fields: ['business_id', 'status'] },
            { fields: ['claimant_user_id', 'status'] },
        ],
    });
    Claim.STATUSES = CLAIM_STATUSES;
    Claim.VERIFICATION_METHODS = VERIFICATION_METHODS;
    // Verification must actually have happened before a claim can be approved. Listed here so
    // the rule is readable next to the methods it governs.
    Claim.METHODS_REQUIRING_COMPLETION = ['email_domain', 'phone_code'];
    return Claim;
};
