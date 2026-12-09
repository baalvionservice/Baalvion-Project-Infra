'use strict';
const { DataTypes } = require('sequelize');

// Baalvion Media public forms: membership applications, contact messages and service interest.
module.exports = (sequelize) => sequelize.define('enquiries', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    type: { type: DataTypes.STRING(20), allowNull: false },
    name: { type: DataTypes.STRING(120), allowNull: false },
    email: { type: DataTypes.STRING(255), allowNull: false },
    channel_url: { type: DataTypes.STRING(500), allowNull: true },
    audience_size: { type: DataTypes.INTEGER, allowNull: true },
    topic: { type: DataTypes.STRING(120), allowNull: true },
    message: { type: DataTypes.TEXT, allowNull: true },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'new' },
    reviewed_by: { type: DataTypes.STRING(64), allowNull: true },
    reviewed_at: { type: DataTypes.DATE, allowNull: true },
}, {
    schema: 'brand',
    tableName: 'enquiries',
    timestamps: true,
    underscored: true,
});
