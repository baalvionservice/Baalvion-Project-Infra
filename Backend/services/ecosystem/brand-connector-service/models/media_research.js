'use strict';
const { DataTypes: T } = require('sequelize');

const options = (tableName, indexes = []) => ({ schema: 'brand', tableName, timestamps: true, underscored: true, indexes });
const id = { type: T.INTEGER, autoIncrement: true, primaryKey: true };
const need = (type) => ({ type, allowNull: false });
const may = (type) => ({ type, allowNull: true });

module.exports = (sequelize) => ({
    MediaResearchChannel: sequelize.define('media_research_channels', {
        id, youtube_id: { type: T.STRING(30), allowNull: false, unique: true }, title: need(T.STRING(200)),
        handle: may(T.STRING(100)), country: may(T.STRING(5)),
        niche: { type: T.STRING(20), allowNull: false, defaultValue: 'other' }, added_by: need(T.STRING(64)),
    }, options('media_research_channels')),
    MediaResearchSnapshot: sequelize.define('media_research_snapshots', {
        id, channel_id: need(T.INTEGER), taken_at: need(T.DATE), subs: may(T.BIGINT), views: need(T.BIGINT), videos: need(T.INTEGER),
        recent: { type: T.JSONB, allowNull: false, defaultValue: [] },
    }, options('media_research_snapshots', [{ fields: ['channel_id', 'taken_at'] }])),
    MediaResearchNiche: sequelize.define('media_research_niches', {
        id, phrase: need(T.STRING(80)), language: { type: T.STRING(5), allowNull: false, defaultValue: 'en' },
        region: { type: T.STRING(2), allowNull: false, defaultValue: 'US' },
        active: { type: T.BOOLEAN, allowNull: false, defaultValue: true }, added_by: need(T.STRING(64)),
    }, options('media_research_niches')),
    MediaResearchScan: sequelize.define('media_research_scans', {
        id, niche_id: need(T.INTEGER), scanned_at: need(T.DATE), results: need(T.INTEGER), median_views: need(T.BIGINT),
        small_wins: need(T.INTEGER), top: { type: T.JSONB, allowNull: false, defaultValue: [] },
    }, options('media_research_scans', [{ fields: ['niche_id', 'scanned_at'] }])),
    MediaResearchExplore: sequelize.define('media_research_explores', {
        id, kind: need(T.STRING(10)), q: need(T.STRING(100)), language: need(T.STRING(5)), region: need(T.STRING(2)),
        explored_at: need(T.DATE), score: may(T.INTEGER), result: need(T.JSONB), created_by: need(T.STRING(64)),
    }, options('media_research_explores', [{ fields: ['kind', 'q', 'region', 'language', 'explored_at'] }])),
    MediaResearchWaitlist: sequelize.define('media_research_waitlist', {
        id, email: { type: T.STRING(254), allowNull: false, unique: true }, plan: need(T.STRING(20)),
    }, options('media_research_waitlist')),
    MediaResearchSaved: sequelize.define('media_research_saved', {
        id, user_id: need(T.STRING(64)), q: need(T.STRING(80)), region: need(T.STRING(2)), language: need(T.STRING(5)),
    }, options('media_research_saved', [{ fields: ['user_id'] }, { unique: true, fields: ['user_id', 'q', 'region', 'language'] }])),
    MediaResearchSavedCheck: sequelize.define('media_research_saved_checks', {
        id, saved_id: need(T.INTEGER), checked_at: need(T.DATE), score: need(T.INTEGER), small_wins: need(T.INTEGER), median_views: need(T.BIGINT),
    }, options('media_research_saved_checks', [{ fields: ['saved_id', 'checked_at'] }])),
    MediaResearchUserTrack: sequelize.define('media_research_user_tracks', {
        id, user_id: need(T.STRING(64)), channel_id: need(T.INTEGER),
    }, options('media_research_user_tracks', [{ fields: ['user_id'] }, { unique: true, fields: ['user_id', 'channel_id'] }])),
    MediaResearchConnection: sequelize.define('media_research_connections', {
        id, user_id: need(T.STRING(64)), youtube_channel_id: need(T.STRING(30)), title: need(T.STRING(200)), token_enc: need(T.TEXT),
        scopes: { type: T.STRING(600), allowNull: false, defaultValue: '' }, monetary: { type: T.BOOLEAN, allowNull: false, defaultValue: false },
        last_synced_at: may(T.DATE), last_sync_note: may(T.STRING(300)),
    }, options('media_research_connections', [{ fields: ['user_id'] }, { unique: true, fields: ['user_id', 'youtube_channel_id'] }])),
    MediaResearchConnectionDay: sequelize.define('media_research_connection_days', {
        id, connection_id: need(T.INTEGER), day: need(T.DATEONLY), views: { type: T.BIGINT, allowNull: false, defaultValue: 0 },
        watch_minutes: { type: T.BIGINT, allowNull: false, defaultValue: 0 }, subs_gained: { type: T.INTEGER, allowNull: false, defaultValue: 0 },
        subs_lost: { type: T.INTEGER, allowNull: false, defaultValue: 0 }, revenue: may(T.DECIMAL(12, 2)),
    }, options('media_research_connection_days', [{ unique: true, fields: ['connection_id', 'day'] }])),
    MediaResearchAiUsage: sequelize.define('media_research_ai_usage', {
        id, user_id: need(T.STRING(64)), feature: need(T.STRING(20)), model: need(T.STRING(60)),
        input_tokens: { type: T.INTEGER, allowNull: false, defaultValue: 0 }, output_tokens: { type: T.INTEGER, allowNull: false, defaultValue: 0 },
        cost_usd: may(T.DECIMAL(10, 5)), credits: { type: T.INTEGER, allowNull: false, defaultValue: 0 }, ok: need(T.BOOLEAN), note: may(T.STRING(200)),
    }, options('media_research_ai_usage', [{ fields: ['user_id', 'created_at'] }])),
    MediaResearchSubscription: sequelize.define('media_research_subscriptions', {
        user_id: { type: T.STRING(64), primaryKey: true }, plan: need(T.STRING(20)), status: need(T.STRING(20)), provider: need(T.STRING(20)),
        provider_ref: may(T.STRING(80)), current_period_end: may(T.DATE),
    }, options('media_research_subscriptions', [{ fields: ['provider_ref'] }])),
    MediaResearchBlock: sequelize.define('media_research_blocks', { user_id: { type: T.STRING(64), primaryKey: true }, reason: need(T.STRING(300)), created_by: need(T.STRING(64)) }, options('media_research_blocks')),
    MediaResearchBillingEvent: sequelize.define('media_research_billing_events', { event_id: { type: T.STRING(80), primaryKey: true }, type: need(T.STRING(60)) }, options('media_research_billing_events')),
    // One row per day (Pacific time, when YouTube resets its allowance): how many units were used.
    MediaResearchQuota: sequelize.define('media_research_quota', {
        day: { type: T.DATEONLY, primaryKey: true }, used: { type: T.INTEGER, allowNull: false, defaultValue: 0 },
        public_used: { type: T.INTEGER, allowNull: false, defaultValue: 0 },
    }, { schema: 'brand', tableName: 'media_research_quota', timestamps: false }),
});
