'use strict';
const { DataTypes } = require('sequelize');

// A creator Hell Road has approved to list channels. One per person; the public store lives at its handle.
module.exports = (sequelize) => sequelize.define('ChannelSeller', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    user_id: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    handle: { type: DataTypes.STRING(30), allowNull: false, unique: true },
    display_name: { type: DataTypes.STRING(80), allowNull: false },
    country: { type: DataTypes.STRING(2), allowNull: false, defaultValue: 'IN' },
    about: { type: DataTypes.STRING(600), allowNull: true },
    status: { type: DataTypes.ENUM('pending', 'verified', 'rejected', 'suspended'), allowNull: false, defaultValue: 'pending' },
    review_note: { type: DataTypes.STRING(500), allowNull: true },
    reviewed_by: { type: DataTypes.STRING(64), allowNull: true },
    reviewed_at: { type: DataTypes.DATE, allowNull: true },
    // The seller's Razorpay Route linked account, entered by staff. Buy now needs it.
    razorpay_account_id: { type: DataTypes.STRING(40), allowNull: true },
    // YouTube is open to every approved seller; the others are asked for and switched on by the main admin.
    requested_platforms: { type: DataTypes.ARRAY(DataTypes.STRING(20)), allowNull: false, defaultValue: [] },
    enabled_platforms: { type: DataTypes.ARRAY(DataTypes.STRING(20)), allowNull: false, defaultValue: [] },
    terms_accepted_at: { type: DataTypes.DATE, allowNull: false },
    certificate_no: { type: DataTypes.STRING(24), allowNull: true, unique: true },
}, { tableName: 'channel_sellers', schema: 'community', underscored: true, timestamps: true });
