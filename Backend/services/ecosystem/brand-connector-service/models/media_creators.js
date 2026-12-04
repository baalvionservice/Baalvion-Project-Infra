'use strict';
const { DataTypes } = require('sequelize');

// A Baalvion Media creator. user_id is empty until the person's login account is linked.
module.exports = (sequelize) => sequelize.define('media_creators', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    user_id: { type: DataTypes.STRING(64), allowNull: true, unique: true },
    enquiry_id: { type: DataTypes.INTEGER, allowNull: true, unique: true },
    display_name: { type: DataTypes.STRING(120), allowNull: false },
    email: { type: DataTypes.STRING(255), allowNull: false },
    channel_url: { type: DataTypes.STRING(500), allowNull: false },
    niche: { type: DataTypes.STRING(60), allowNull: true },
    country: { type: DataTypes.STRING(2), allowNull: true },
    bio: { type: DataTypes.STRING(1000), allowNull: true },
    relationship: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'independent' },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'applied' },
    manager_user_id: { type: DataTypes.STRING(64), allowNull: true },
    listed_consent: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    platforms: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    audience: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    commercial: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    phone: { type: DataTypes.STRING(30), allowNull: true },
    total_followers: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
    kit_updated_at: { type: DataTypes.DATE, allowNull: true },
    kit_checked_at: { type: DataTypes.DATE, allowNull: true },
    kit_checked_by: { type: DataTypes.STRING(64), allowNull: true },
}, { schema: 'brand', tableName: 'media_creators', timestamps: true, underscored: true });
