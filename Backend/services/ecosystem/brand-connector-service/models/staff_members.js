'use strict';
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('staff_members', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    user_id: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    display_name: { type: DataTypes.STRING(120), allowNull: false },
    role: { type: DataTypes.STRING(40), allowNull: false },
    active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, { schema: 'brand', tableName: 'staff_members', timestamps: true, underscored: true });
