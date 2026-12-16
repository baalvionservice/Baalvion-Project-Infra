'use strict';
const { DataTypes } = require('sequelize');

// One channel offered for sale. Figures are what the seller typed; stats_checked records that
// Hell Road staff compared them with the seller's own analytics.
module.exports = (sequelize) => sequelize.define('ChannelListing', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    seller_id: { type: DataTypes.UUID, allowNull: false },
    platform: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'youtube' },
    channel_url: { type: DataTypes.STRING(200), allowNull: false },
    category: { type: DataTypes.STRING(30), allowNull: false },
    title: { type: DataTypes.STRING(120), allowNull: false },
    niche: { type: DataTypes.STRING(60), allowNull: false },
    language: { type: DataTypes.STRING(40), allowNull: false },
    description: { type: DataTypes.STRING(2000), allowNull: true },
    subscribers: { type: DataTypes.BIGINT, allowNull: false },
    videos: { type: DataTypes.INTEGER, allowNull: false },
    views_90d: { type: DataTypes.BIGINT, allowNull: false },
    watch_hours_90d: { type: DataTypes.BIGINT, allowNull: false },
    subscribers_gained_90d: { type: DataTypes.BIGINT, allowNull: false },
    revenue_90d: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
    monetised: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    price: { type: DataTypes.BIGINT, allowNull: false },
    currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'USD' },
    status: { type: DataTypes.ENUM('pending', 'approved', 'reserved', 'rejected', 'withdrawn', 'sold'), allowNull: false, defaultValue: 'pending' },
    stats_checked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    review_note: { type: DataTypes.STRING(500), allowNull: true },
    reviewed_by: { type: DataTypes.STRING(64), allowNull: true },
    reviewed_at: { type: DataTypes.DATE, allowNull: true },
}, {
    tableName: 'channel_listings', schema: 'community', underscored: true, timestamps: true,
    indexes: [{ fields: ['status'] }, { fields: ['seller_id'] }, { fields: ['channel_url'] }],
});
