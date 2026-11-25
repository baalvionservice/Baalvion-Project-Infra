'use strict';
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('media_tickets', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    user_id: { type: DataTypes.STRING(64), allowNull: false },
    email: { type: DataTypes.STRING(255), allowNull: false },
    subject: { type: DataTypes.STRING(160), allowNull: false },
    category: { type: DataTypes.STRING(30), allowNull: false },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'open' },
    priority: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'normal' },
    assignee_id: { type: DataTypes.STRING(64), allowNull: true },
    due_at: { type: DataTypes.DATE, allowNull: false },
}, { schema: 'brand', tableName: 'media_tickets', timestamps: true, underscored: true });
