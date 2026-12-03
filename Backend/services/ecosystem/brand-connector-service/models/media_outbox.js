'use strict';
const { DataTypes } = require('sequelize');

// Emails waiting to be sent, or only recorded when sending is switched off (service/mailer.js).
module.exports = (sequelize) => sequelize.define('media_outbox', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    to_email: { type: DataTypes.STRING(255), allowNull: false },
    subject: { type: DataTypes.STRING(200), allowNull: false },
    body: { type: DataTypes.STRING(6000), allowNull: false },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'recorded' },
    announcement_id: { type: DataTypes.INTEGER, allowNull: true },
}, { schema: 'brand', tableName: 'media_outbox', timestamps: true, updatedAt: false, underscored: true });
