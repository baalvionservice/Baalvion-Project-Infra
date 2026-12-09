'use strict';
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('media_briefs', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    brand_id: { type: DataTypes.INTEGER, allowNull: false },
    title: { type: DataTypes.STRING(160), allowNull: false },
    goals: { type: DataTypes.STRING(2000), allowNull: false },
    deliverables: { type: DataTypes.STRING(2000), allowNull: false },
    usage_rights: { type: DataTypes.STRING(1000), allowNull: false },
    cancellation_terms: { type: DataTypes.STRING(1000), allowNull: false },
    budget: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    currency: { type: DataTypes.STRING(3), allowNull: false },
    deadline: { type: DataTypes.DATEONLY, allowNull: false },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'submitted' },
    review_note: { type: DataTypes.STRING(500), allowNull: true },
}, { schema: 'brand', tableName: 'media_briefs', timestamps: true, underscored: true });
