'use strict';
const { DataTypes } = require('sequelize');

// One purchase of tickets. "pending" holds seats for a short while; "submitted" is a UPI payment
// waiting for staff to check the bank; "refunding" marks a Razorpay refund in progress.
module.exports = (sequelize) => sequelize.define('TicketOrder', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    code: { type: DataTypes.STRING(20), allowNull: false, unique: true },
    type_id: { type: DataTypes.UUID, allowNull: false },
    event_id: { type: DataTypes.UUID, allowNull: false },
    user_id: { type: DataTypes.STRING(64), allowNull: false },
    buyer_name: { type: DataTypes.STRING(120), allowNull: false },
    buyer_phone: { type: DataTypes.STRING(32), allowNull: false },
    quantity: { type: DataTypes.INTEGER, allowNull: false },
    amount: { type: DataTypes.BIGINT, allowNull: false },
    method: { type: DataTypes.ENUM('upi', 'razorpay'), allowNull: false },
    status: {
        type: DataTypes.ENUM('pending', 'submitted', 'paid', 'used', 'rejected', 'cancelled', 'refunding', 'refund_due', 'refunded'),
        allowNull: false, defaultValue: 'pending',
    },
    upi_reference: { type: DataTypes.STRING(40), allowNull: true, unique: true },
    provider_order_id: { type: DataTypes.STRING(64), allowNull: true, unique: true },
    provider_payment_id: { type: DataTypes.STRING(64), allowNull: true },
    paid_at: { type: DataTypes.DATE, allowNull: true },
    used_at: { type: DataTypes.DATE, allowNull: true },
}, {
    tableName: 'ticket_orders', schema: 'community', underscored: true, timestamps: true,
    indexes: [{ fields: ['type_id', 'status'] }, { fields: ['user_id'] }, { fields: ['event_id'] }, { fields: ['status'] }],
});
