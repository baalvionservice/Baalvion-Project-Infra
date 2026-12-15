'use strict';
const { DataTypes } = require('sequelize');

// Whether each kind of seller is open to new applications. A type with no row is open, so an empty table changes nothing.
module.exports = (sequelize) => sequelize.define('SellerTypeSetting', {
    type: { type: DataTypes.STRING(20), primaryKey: true },
    enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    // Shown to people who try to apply while the type is closed.
    note: { type: DataTypes.STRING(300), allowNull: true },
    updated_by: { type: DataTypes.STRING(64), allowNull: true },
}, { tableName: 'seller_type_settings', schema: 'community', underscored: true, timestamps: true });
