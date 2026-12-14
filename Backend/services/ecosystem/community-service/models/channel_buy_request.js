'use strict';
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('ChannelBuyRequest', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    listing_id: { type: DataTypes.UUID, allowNull: false },
    buyer_id: { type: DataTypes.STRING(64), allowNull: false },
    message: { type: DataTypes.STRING(600), allowNull: true },
    status: { type: DataTypes.ENUM('new', 'contacted', 'closed'), allowNull: false, defaultValue: 'new' },
}, {
    tableName: 'channel_buy_requests', schema: 'community', underscored: true, timestamps: true,
    indexes: [{ unique: true, fields: ['listing_id', 'buyer_id'] }],
});
