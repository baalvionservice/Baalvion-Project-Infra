'use strict';
const { DataTypes: T } = require('sequelize');

const options = (tableName, extra = {}) => ({ schema: 'brand', tableName, timestamps: true, underscored: true, ...extra });
const id = { type: T.INTEGER, autoIncrement: true, primaryKey: true };
const need = (type) => ({ type, allowNull: false });
const may = (type) => ({ type, allowNull: true });

module.exports = (sequelize) => ({
    // A colleague of the brand's owner. Created as an unused invitation code, then claimed.
    MediaBrandMember: sequelize.define('media_brand_members', {
        id, brand_id: need(T.INTEGER), user_id: { type: T.STRING(64), allowNull: true, unique: true },
        label: need(T.STRING(120)), role: need(T.STRING(10)), code_hash: may(T.STRING(64)), expires_at: may(T.DATE),
    }, options('media_brand_members')),
    MediaShortlist: sequelize.define('media_shortlists', {
        id, brand_id: need(T.INTEGER), creator_id: need(T.INTEGER),
    }, options('media_shortlists', { updatedAt: false, indexes: [{ unique: true, fields: ['brand_id', 'creator_id'] }] })),
    MediaMessage: sequelize.define('media_messages', {
        id, invite_id: need(T.INTEGER), side: need(T.STRING(10)), author_id: need(T.STRING(64)), body: need(T.STRING(2000)),
    }, options('media_messages', { updatedAt: false })),
    MediaReferral: sequelize.define('media_referrals', {
        id, referrer_creator_id: need(T.INTEGER), referred_creator_id: { type: T.INTEGER, allowNull: false, unique: true },
    }, options('media_referrals', { updatedAt: false })),
    MediaLesson: sequelize.define('media_lessons', {
        id, creator_id: need(T.INTEGER), slug: need(T.STRING(80)),
    }, options('media_lessons', { updatedAt: false, indexes: [{ unique: true, fields: ['creator_id', 'slug'] }] })),
});
