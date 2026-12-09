'use strict';
const { DataTypes } = require('sequelize');

// Each submission is a new row, so earlier versions and their feedback are kept.
module.exports = (sequelize) => sequelize.define('media_deliverables', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    invite_id: { type: DataTypes.INTEGER, allowNull: false },
    link: { type: DataTypes.STRING(500), allowNull: false },
    notes: { type: DataTypes.STRING(1000), allowNull: true },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'submitted' },
    feedback: { type: DataTypes.STRING(1000), allowNull: true },
    reviewed_at: { type: DataTypes.DATE, allowNull: true },
}, { schema: 'brand', tableName: 'media_deliverables', timestamps: true, underscored: true });
