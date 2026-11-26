'use strict';
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('media_consents', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    user_id: { type: DataTypes.STRING(64), allowNull: false },
    version: { type: DataTypes.STRING(20), allowNull: false },
}, { schema: 'brand', tableName: 'media_consents', timestamps: true, updatedAt: false, underscored: true, indexes: [{ unique: true, fields: ['user_id', 'version'] }] });
