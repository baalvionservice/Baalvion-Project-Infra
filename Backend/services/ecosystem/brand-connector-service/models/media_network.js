'use strict';
const { DataTypes } = require('sequelize');

// Regional staff teams and announcements to creators (migration 033).
module.exports = (sequelize) => {
    const opts = (tableName, extra = {}) => ({ schema: 'brand', tableName, timestamps: true, underscored: true, ...extra });
    const MediaTeam = sequelize.define('media_teams', {
        id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
        name: { type: DataTypes.STRING(80), allowNull: false, unique: true },
        countries: { type: DataTypes.ARRAY(DataTypes.STRING(2)), allowNull: false, defaultValue: [] },
    }, opts('media_teams'));
    const MediaTeamMember = sequelize.define('media_team_members', {
        team_id: { type: DataTypes.INTEGER, allowNull: false, primaryKey: true },
        user_id: { type: DataTypes.STRING(64), allowNull: false, primaryKey: true },
    }, opts('media_team_members', { updatedAt: false }));
    const MediaAnnouncement = sequelize.define('media_announcements', {
        id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
        subject: { type: DataTypes.STRING(160), allowNull: false },
        body: { type: DataTypes.STRING(5000), allowNull: false },
        send_email: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        statuses: { type: DataTypes.ARRAY(DataTypes.STRING(20)), allowNull: false, defaultValue: ['active'] },
        countries: { type: DataTypes.ARRAY(DataTypes.STRING(2)), allowNull: false, defaultValue: [] },
        relationship: { type: DataTypes.STRING(20), allowNull: true },
        team_id: { type: DataTypes.INTEGER, allowNull: true },
        status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'draft' },
        created_by: { type: DataTypes.STRING(64), allowNull: false },
        edited_by: { type: DataTypes.STRING(64), allowNull: true },
        approved_by: { type: DataTypes.STRING(64), allowNull: true },
        sent_at: { type: DataTypes.DATE, allowNull: true },
        audience_count: { type: DataTypes.INTEGER, allowNull: true },
        emails_queued: { type: DataTypes.INTEGER, allowNull: true },
    }, opts('media_announcements'));
    return { MediaTeam, MediaTeamMember, MediaAnnouncement };
};
