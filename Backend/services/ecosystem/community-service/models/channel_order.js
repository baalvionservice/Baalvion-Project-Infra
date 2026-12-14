'use strict';
const { DataTypes } = require('sequelize');

// One purchase. All money is in paise. The seller's share is a Razorpay Route transfer that stays
// on hold until the buyer confirms (or the check window ends); "releasing" and "refunding" mark a
// call to Razorpay in progress so two requests cannot move the same money.
module.exports = (sequelize) => sequelize.define('ChannelOrder', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    listing_id: { type: DataTypes.UUID, allowNull: false },
    seller_id: { type: DataTypes.UUID, allowNull: false },
    buyer_id: { type: DataTypes.STRING(64), allowNull: false },
    buyer_google_email: { type: DataTypes.STRING(160), allowNull: false },
    amount: { type: DataTypes.BIGINT, allowNull: false },
    commission: { type: DataTypes.BIGINT, allowNull: false },
    seller_amount: { type: DataTypes.BIGINT, allowNull: false },
    provider_order_id: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    provider_payment_id: { type: DataTypes.STRING(64), allowNull: true },
    status: {
        type: DataTypes.ENUM('created', 'paid', 'handed_over', 'disputed', 'releasing', 'completed', 'refunding', 'refunded'),
        allowNull: false, defaultValue: 'created',
    },
    problem_note: { type: DataTypes.STRING(600), allowNull: true },
    paid_at: { type: DataTypes.DATE, allowNull: true },
    handover_due_at: { type: DataTypes.DATE, allowNull: true },
    handed_over_at: { type: DataTypes.DATE, allowNull: true },
    confirm_due_at: { type: DataTypes.DATE, allowNull: true },
    closed_at: { type: DataTypes.DATE, allowNull: true },
}, {
    tableName: 'channel_orders', schema: 'community', underscored: true, timestamps: true,
    indexes: [{ fields: ['listing_id'] }, { fields: ['buyer_id'] }, { fields: ['seller_id'] }, { fields: ['status'] }],
});
