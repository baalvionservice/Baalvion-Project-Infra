'use strict';
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('media_documents', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    owner_user_id: { type: DataTypes.STRING(64), allowNull: false },
    kind: { type: DataTypes.STRING(20), allowNull: false },
    filename: { type: DataTypes.STRING(160), allowNull: false },
    mime: { type: DataTypes.STRING(40), allowNull: false },
    size: { type: DataTypes.INTEGER, allowNull: false },
    storage_name: { type: DataTypes.STRING(64), allowNull: false },
    scan: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'not_scanned' },
}, { schema: 'brand', tableName: 'media_documents', timestamps: true, updatedAt: false, underscored: true });
