'use strict';
const { DataTypes } = require('sequelize');

// A screenshot a seller supplied for one listing. Seen only by that seller and by staff.
module.exports = (sequelize) => sequelize.define('ChannelProof', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    listing_id: { type: DataTypes.UUID, allowNull: false },
    mime: { type: DataTypes.STRING(20), allowNull: false },
    bytes: { type: DataTypes.BLOB, allowNull: false },
}, { tableName: 'channel_proofs', schema: 'community', underscored: true, timestamps: true, indexes: [{ fields: ['listing_id'] }] });
