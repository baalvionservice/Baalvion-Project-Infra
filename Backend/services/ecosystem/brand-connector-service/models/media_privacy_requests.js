'use strict';
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('media_privacy_requests', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    user_id: { type: DataTypes.STRING(64), allowNull: false },
    email: { type: DataTypes.STRING(255), allowNull: false },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'open' },
    due_at: { type: DataTypes.DATE, allowNull: false },
    outcome: { type: DataTypes.STRING(1000), allowNull: true },
}, { schema: 'brand', tableName: 'media_privacy_requests', timestamps: true, underscored: true });
