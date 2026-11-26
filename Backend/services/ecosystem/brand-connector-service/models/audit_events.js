'use strict';
const { DataTypes } = require('sequelize');

// Append-only: nothing in this service updates or deletes a row.
module.exports = (sequelize) => sequelize.define('audit_events', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    actor_id: { type: DataTypes.STRING(64), allowNull: false },
    actor_role: { type: DataTypes.STRING(40), allowNull: false },
    action: { type: DataTypes.STRING(60), allowNull: false },
    target_type: { type: DataTypes.STRING(40), allowNull: false },
    target_id: { type: DataTypes.STRING(64), allowNull: false },
    before: { type: DataTypes.JSONB, allowNull: true },
    after: { type: DataTypes.JSONB, allowNull: true },
    note: { type: DataTypes.STRING(500), allowNull: true },
}, { schema: 'brand', tableName: 'audit_events', timestamps: true, updatedAt: false, underscored: true });
