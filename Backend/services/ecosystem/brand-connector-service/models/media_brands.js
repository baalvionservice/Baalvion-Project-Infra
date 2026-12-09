'use strict';
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('media_brands', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    user_id: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    company_name: { type: DataTypes.STRING(160), allowNull: false },
    website: { type: DataTypes.STRING(500), allowNull: false },
    contact_name: { type: DataTypes.STRING(120), allowNull: false },
    email: { type: DataTypes.STRING(255), allowNull: false },
    country: { type: DataTypes.STRING(2), allowNull: true },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'pending' },
}, { schema: 'brand', tableName: 'media_brands', timestamps: true, underscored: true });
