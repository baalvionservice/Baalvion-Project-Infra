'use strict';
const { DataTypes } = require('sequelize');

// Emails that would be sent. Nothing in this service sends them.
module.exports = (sequelize) => sequelize.define('media_outbox', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    to_email: { type: DataTypes.STRING(255), allowNull: false },
    subject: { type: DataTypes.STRING(200), allowNull: false },
    body: { type: DataTypes.STRING(1000), allowNull: false },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'recorded' },
}, { schema: 'brand', tableName: 'media_outbox', timestamps: true, updatedAt: false, underscored: true });
