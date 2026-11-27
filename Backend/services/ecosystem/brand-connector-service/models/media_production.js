'use strict';
const { DataTypes: T } = require('sequelize');

const options = (tableName, indexes) => ({ schema: 'brand', tableName, timestamps: true, underscored: true, indexes });
const id = { type: T.INTEGER, autoIncrement: true, primaryKey: true };
const need = (type) => ({ type, allowNull: false });
const may = (type) => ({ type, allowNull: true });

module.exports = (sequelize) => ({
    // "status" is the production stage; the shared list helper filters on that name.
    MediaProduction: sequelize.define('media_productions', {
        id, title: need(T.STRING(160)), kind: need(T.STRING(20)),
        status: { type: T.STRING(30), allowNull: false, defaultValue: 'idea' },
        priority: { type: T.STRING(10), allowNull: false, defaultValue: 'normal' },
        platform: may(T.STRING(20)), owner_staff_id: may(T.INTEGER), creator_id: may(T.INTEGER),
        due_date: may(T.DATEONLY), publish_at: may(T.DATE), published_url: may(T.STRING(500)), notes: may(T.STRING(5000)),
        created_by: need(T.STRING(64)),
    }, options('media_productions', [{ fields: ['status'] }, { fields: ['publish_at'] }, { fields: ['due_date'] }])),
    MediaProductionTask: sequelize.define('media_production_tasks', {
        id, production_id: need(T.INTEGER), title: need(T.STRING(160)),
        assignee_staff_id: may(T.INTEGER), due_date: may(T.DATEONLY), done_at: may(T.DATE),
    }, options('media_production_tasks', [{ fields: ['production_id'] }])),
});
