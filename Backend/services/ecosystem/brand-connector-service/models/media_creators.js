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
    // The creator's own settings, so dates, numbers and money show the way they expect (migration 033).
    timezone: { type: DataTypes.STRING(64), allowNull: true },
    language: { type: DataTypes.STRING(12), allowNull: true },
    payout_currency: { type: DataTypes.STRING(3), allowNull: true },
    bio: { type: DataTypes.STRING(1000), allowNull: true },
    relationship: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'independent' },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'applied' },
    manager_user_id: { type: DataTypes.STRING(64), allowNull: true },
    listed_consent: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    // Off: announcements still show in the studio but are not emailed (migration 034).
    announcement_emails: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    platforms: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    audience: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    commercial: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    phone: { type: DataTypes.STRING(30), allowNull: true },
    total_followers: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
    kit_updated_at: { type: DataTypes.DATE, allowNull: true },
    kit_checked_at: { type: DataTypes.DATE, allowNull: true },
    kit_checked_by: { type: DataTypes.STRING(64), allowNull: true },
}, { schema: 'brand', tableName: 'media_creators', timestamps: true, underscored: true });
