'use strict';
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('media_ticket_messages', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    ticket_id: { type: DataTypes.INTEGER, allowNull: false },
    from_staff: { type: DataTypes.BOOLEAN, allowNull: false },
    author_id: { type: DataTypes.STRING(64), allowNull: false },
    internal: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    body: { type: DataTypes.STRING(4000), allowNull: false },
}, { schema: 'brand', tableName: 'media_ticket_messages', timestamps: true, updatedAt: false, underscored: true });
