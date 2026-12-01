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
        // Set only for videos on one of our own channels.
        company_channel_id: may(T.INTEGER), description: may(T.STRING(5000)), tags: may(T.STRING(500)),
        synthetic: may(T.BOOLEAN), review_url: may(T.STRING(500)),
        // Everyone who wrote what is being approved; none of them may approve it.
        authors: { type: T.JSONB, allowNull: false, defaultValue: [] },
        approved_at: may(T.DATE), approved_by_staff_id: may(T.INTEGER),
    }, options('media_productions', [{ fields: ['status'] }, { fields: ['publish_at'] }, { fields: ['due_date'] }, { fields: ['company_channel_id'] }])),
    MediaCompanyChannel: sequelize.define('media_company_channels', {
        id, name: { type: T.STRING(100), allowNull: false, unique: true },
        platform: { type: T.STRING(20), allowNull: false, defaultValue: 'youtube' },
        url: may(T.STRING(500)), language: may(T.STRING(10)), made_for_kids: may(T.BOOLEAN),
        owner_staff_id: may(T.INTEGER), backup_staff_id: may(T.INTEGER),
        active: { type: T.BOOLEAN, allowNull: false, defaultValue: true },
    }, options('media_company_channels', [])),
    MediaProductionTask: sequelize.define('media_production_tasks', {
        id, production_id: need(T.INTEGER), title: need(T.STRING(160)),
        assignee_staff_id: may(T.INTEGER), due_date: may(T.DATEONLY), done_at: may(T.DATE),
    }, options('media_production_tasks', [{ fields: ['production_id'] }])),
});
