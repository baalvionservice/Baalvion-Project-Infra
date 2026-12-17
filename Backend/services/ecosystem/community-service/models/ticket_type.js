'use strict';
const { DataTypes } = require('sequelize');

// A ticket or pass on sale for one club event. Money is in US cents.
module.exports = (sequelize) => sequelize.define('TicketType', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    event_id: { type: DataTypes.UUID, allowNull: false },
    name: { type: DataTypes.STRING(80), allowNull: false },
    price: { type: DataTypes.BIGINT, allowNull: false },
    quantity: { type: DataTypes.INTEGER, allowNull: false },
    active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, { tableName: 'ticket_types', schema: 'community', underscored: true, timestamps: true, indexes: [{ fields: ['event_id'] }] });
