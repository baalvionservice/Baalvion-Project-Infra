'use strict';
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('media_invites', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    brief_id: { type: DataTypes.INTEGER, allowNull: false },
    creator_id: { type: DataTypes.INTEGER, allowNull: false },
    fee: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'invited' },
    responded_at: { type: DataTypes.DATE, allowNull: true },
}, {
    schema: 'brand', tableName: 'media_invites', timestamps: true, underscored: true,
    indexes: [{ unique: true, fields: ['brief_id', 'creator_id'] }],
});
