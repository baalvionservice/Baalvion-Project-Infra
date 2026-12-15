'use strict';
const { DataTypes: T } = require('sequelize');

// Sequelize names the timestamp attributes createdAt/updatedAt, but this code base reads created_at/updated_at. Without these getters those reads were undefined and dates silently vanished from API answers.
const getterMethods = { created_at() { return this.getDataValue('createdAt') ?? this.getDataValue('created_at'); }, updated_at() { return this.getDataValue('updatedAt') ?? this.getDataValue('updated_at'); } };
const options = (tableName, indexes = []) => ({ schema: 'brand', tableName, timestamps: true, underscored: true, indexes, getterMethods });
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
    MediaResearchTitleWatch: sequelize.define('media_research_title_watch', {
        video_id: { type: T.STRING(20), primaryKey: true },
        title: { type: T.STRING(200), allowNull: false }, old_title: T.STRING(200),
        channel: { type: T.STRING(200), allowNull: false }, region: { type: T.STRING(2), allowNull: false }, keyword: { type: T.STRING(100), allowNull: false },
        views: { type: T.BIGINT, allowNull: false }, views_at_change: T.BIGINT, changed_at: T.DATE,
        first_seen: { type: T.DATE, allowNull: false }, checked_at: { type: T.DATE, allowNull: false },
    }, options('media_research_title_watch')),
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
        interval: may(T.STRING(5)), currency: may(T.STRING(3)), amount_minor: may(T.INTEGER), price_id: may(T.INTEGER),
        cancel_at_period_end: { type: T.BOOLEAN, allowNull: false, defaultValue: false }, pending_plan: may(T.STRING(20)), pending_price_id: may(T.INTEGER),
        coupon_id: may(T.INTEGER), last_failed_at: may(T.DATE), failure_reason: may(T.STRING(200)),
    }, options('media_research_subscriptions', [{ fields: ['provider_ref'] }])),
    // The plan catalog and its prices are data, so staff can change them without a release. Razorpay plans are immutable, so a price change makes a new provider plan.
    MediaResearchPlan: sequelize.define('media_research_plans', {
        id: { type: T.STRING(20), primaryKey: true }, name: need(T.STRING(40)), rank: need(T.INTEGER), active: { type: T.BOOLEAN, allowNull: false, defaultValue: true },
        highlights: { type: T.JSONB, allowNull: false, defaultValue: [] }, limits: need(T.JSONB),
    }, options('media_research_plans')),
    MediaResearchPlanPrice: sequelize.define('media_research_plan_prices', {
        id, plan_id: need(T.STRING(20)), interval: need(T.STRING(5)), currency: need(T.STRING(3)), amount_minor: need(T.INTEGER),
        provider_plan_id: may(T.STRING(80)), active: { type: T.BOOLEAN, allowNull: false, defaultValue: true },
    }, options('media_research_plan_prices', [{ unique: true, fields: ['plan_id', 'interval', 'currency'] }])),
    MediaResearchSubPayment: sequelize.define('media_research_subscription_payments', {
        id, user_id: need(T.STRING(64)), provider_payment_id: { type: T.STRING(80), allowNull: false, unique: true }, provider_ref: may(T.STRING(80)), invoice_ref: may(T.STRING(80)),
        status: need(T.STRING(12)), amount_minor: need(T.BIGINT), currency: need(T.STRING(3)), plan: may(T.STRING(20)), interval: may(T.STRING(5)),
        failure_reason: may(T.STRING(200)), occurred_at: need(T.DATE), international: may(T.BOOLEAN),
    }, options('media_research_subscription_payments', [{ fields: ['user_id', 'occurred_at'] }])),
    // A one-time PayU or Cashfree payment for a month or a year of a plan. The central payment service holds the charge itself.
    MediaResearchPassOrder: sequelize.define('media_research_pass_orders', {
        id, user_id: need(T.STRING(64)), provider: need(T.STRING(20)), plan_id: need(T.STRING(20)), interval: need(T.STRING(5)), currency: need(T.STRING(3)),
        amount_minor: need(T.INTEGER), price_id: may(T.INTEGER), gateway_id: may(T.STRING(80)), provider_ref: may(T.STRING(80)),
        status: need(T.STRING(10)), paid_at: may(T.DATE), period_end: may(T.DATE), note: may(T.STRING(200)),
    }, options('media_research_pass_orders', [{ fields: ['user_id', 'created_at'] }, { fields: ['status', 'created_at'] }])),
    // The country a signed-in person was last seen in: two letters, never an address.
    MediaResearchUserRegion: sequelize.define('media_research_user_regions', {
        user_id: { type: T.STRING(64), primaryKey: true }, country: need(T.STRING(2)), first_seen_at: need(T.DATE), last_seen_at: need(T.DATE),
    }, { schema: 'brand', tableName: 'media_research_user_regions', timestamps: false }),
    // Weekly summary email choice. weekly_summary stays false until the person switches it on.
    MediaResearchEmailPref: sequelize.define('media_research_email_prefs', {
        user_id: { type: T.STRING(64), primaryKey: true }, email: may(T.STRING(254)), weekly_summary: { type: T.BOOLEAN, allowNull: false, defaultValue: false },
        consented_at: may(T.DATE), unsubscribe_token: { type: T.STRING(64), allowNull: false, unique: true }, last_sent_at: may(T.DATE),
    }, options('media_research_email_prefs')),
    // One row per person per day they opened the site signed in; powers the visit streak.
    MediaResearchVisit: sequelize.define('media_research_visits', {
        user_id: { type: T.STRING(64), primaryKey: true }, day: { type: T.DATEONLY, primaryKey: true },
    }, { schema: 'brand', tableName: 'media_research_visits', timestamps: false }),
    MediaResearchExtensionCode: sequelize.define('media_research_extension_codes', {
        code_hash: { type: T.STRING(64), primaryKey: true }, user_id: need(T.STRING(64)), email_verified: { type: T.BOOLEAN, allowNull: false, defaultValue: false },
        expires_at: need(T.DATE), used_at: may(T.DATE),
    }, options('media_research_extension_codes', [{ fields: ['user_id', 'created_at'] }])),
    MediaResearchExtensionToken: sequelize.define('media_research_extension_tokens', {
        id, user_id: need(T.STRING(64)), token_hash: { type: T.STRING(64), allowNull: false, unique: true }, label: need(T.STRING(60)),
        email_verified: { type: T.BOOLEAN, allowNull: false, defaultValue: false }, expires_at: need(T.DATE), last_used_at: may(T.DATE), revoked_at: may(T.DATE),
    }, options('media_research_extension_tokens', [{ fields: ['user_id'] }])),
    MediaResearchProfile: sequelize.define('media_research_profiles', {
        user_id: { type: T.STRING(64), primaryKey: true }, role: may(T.STRING(16)), experience: may(T.STRING(16)), focuses: { type: T.JSONB, allowNull: false, defaultValue: [] },
        channel_name: may(T.STRING(120)), niche: may(T.STRING(60)), country: may(T.STRING(2)), about: may(T.STRING(500)), onboarded_at: may(T.DATE), skipped: { type: T.BOOLEAN, allowNull: false, defaultValue: false },
    }, options('media_research_profiles')),
    MediaResearchShare: sequelize.define('media_research_shares', {
        id, user_id: need(T.STRING(64)), token_hash: { type: T.STRING(64), allowNull: false, unique: true }, label: need(T.STRING(60)), expires_at: need(T.DATE), revoked_at: may(T.DATE),
        views: { type: T.INTEGER, allowNull: false, defaultValue: 0 }, last_viewed_at: may(T.DATE),
    }, options('media_research_shares', [{ fields: ['user_id'] }])),
    MediaResearchAccess: sequelize.define('media_research_access', {
        id, user_id: { type: T.STRING(64), allowNull: false, unique: true }, email: may(T.STRING(254)), name: may(T.STRING(120)), country: may(T.STRING(2)), niche: may(T.STRING(60)), about: may(T.STRING(1000)),
        socials: { type: T.JSONB, allowNull: false, defaultValue: [] }, total_followers: { type: T.BIGINT, allowNull: false, defaultValue: 0 },
        status: { type: T.STRING(10), allowNull: false, defaultValue: 'waiting' }, staff_note: may(T.STRING(500)), decided_by: may(T.STRING(64)), decided_at: may(T.DATE), submitted_at: need(T.DATE),
    }, options('media_research_access', [{ unique: true, fields: ['user_id'] }, { fields: ['status', 'submitted_at'] }])),
    MediaResearchFeedback: sequelize.define('media_research_feedback', { id, user_id: need(T.STRING(64)), message: need(T.STRING(1000)), page: may(T.STRING(120)) }, options('media_research_feedback', [{ fields: ['created_at'] }])),
    MediaResearchProject: sequelize.define('media_research_projects', {
        id, user_id: need(T.STRING(64)), name: need(T.STRING(80)), connection_id: may(T.INTEGER), channel_id: may(T.INTEGER), workspace_id: may(T.INTEGER),
    }, options('media_research_projects', [{ fields: ['user_id'] }])),
    MediaResearchProjectItem: sequelize.define('media_research_project_items', {
        id, project_id: need(T.INTEGER), kind: need(T.STRING(10)), ref_id: need(T.INTEGER),
    }, options('media_research_project_items', [{ unique: true, fields: ['project_id', 'kind', 'ref_id'] }])),
    MediaResearchRankTrack: sequelize.define('media_research_rank_tracks', {
        id, user_id: need(T.STRING(64)), q: need(T.STRING(80)), region: need(T.STRING(2)), language: need(T.STRING(5)),
        kind: need(T.STRING(7)), target_id: need(T.STRING(30)), target_label: need(T.STRING(200)),
    }, options('media_research_rank_tracks', [{ fields: ['user_id'] }, { unique: true, name: 'media_research_rank_tracks_uniq', fields: ['user_id', 'q', 'region', 'language', 'kind', 'target_id'] }])),
    MediaResearchRankCheck: sequelize.define('media_research_rank_checks', {
        id, track_id: need(T.INTEGER), day: need(T.DATEONLY), rank: may(T.INTEGER), checked_at: need(T.DATE),
    }, options('media_research_rank_checks', [{ unique: true, fields: ['track_id', 'day'] }])),
    MediaResearchReport: sequelize.define('media_research_reports', {
        id, user_id: need(T.STRING(64)), name: need(T.STRING(80)), template: may(T.STRING(30)), widgets: { type: T.JSONB, allowNull: false, defaultValue: [] },
    }, options('media_research_reports', [{ fields: ['user_id'] }])),
    MediaResearchBlock: sequelize.define('media_research_blocks', { user_id: { type: T.STRING(64), primaryKey: true }, reason: need(T.STRING(300)), created_by: need(T.STRING(64)) }, options('media_research_blocks')),
    MediaResearchBillingEvent: sequelize.define('media_research_billing_events', { event_id: { type: T.STRING(80), primaryKey: true }, type: need(T.STRING(60)) }, options('media_research_billing_events')),
    MediaResearchSetting: sequelize.define('media_research_settings', { key: { type: T.STRING(60), primaryKey: true }, value: need(T.JSONB), updated_by: may(T.STRING(64)) }, options('media_research_settings')),
    MediaResearchTrialClaim: sequelize.define('media_research_trial_claims', { user_id: { type: T.STRING(64), primaryKey: true }, ip_hash: may(T.STRING(64)), outcome: need(T.STRING(30)) }, options('media_research_trial_claims')),
    // The Pro-access ledger. Rows are only ever added; days is what was really given, requested_days what was asked for (the difference is the stacking cap).
    MediaResearchGrant: sequelize.define('media_research_grants', {
        id, user_id: need(T.STRING(64)), source: need(T.STRING(12)), ref: need(T.STRING(80)), days: need(T.INTEGER), requested_days: need(T.INTEGER),
        starts_at: need(T.DATE), ends_at: need(T.DATE), note: may(T.STRING(200)),
    }, options('media_research_grants', [{ unique: true, fields: ['user_id', 'source', 'ref'] }, { fields: ['user_id', 'ends_at'] }])),
    MediaResearchReferralCode: sequelize.define('media_research_referral_codes', { user_id: { type: T.STRING(64), primaryKey: true }, code: { type: T.STRING(12), allowNull: false, unique: true } }, options('media_research_referral_codes')),
    MediaResearchReferral: sequelize.define('media_research_referrals', {
        id, referrer_id: need(T.STRING(64)), referee_id: { type: T.STRING(64), allowNull: false, unique: true }, code: need(T.STRING(12)),
        status: need(T.STRING(12)), reason: may(T.STRING(60)), ip_hash: may(T.STRING(64)), rewarded_at: may(T.DATE),
    }, options('media_research_referrals', [{ fields: ['referrer_id', 'status'] }])),
    MediaResearchCoupon: sequelize.define('media_research_coupons', {
        id, code: { type: T.STRING(40), allowNull: false, unique: true }, kind: need(T.STRING(12)), value: need(T.INTEGER), currency: may(T.STRING(3)),
        audience: { type: T.STRING(12), allowNull: false, defaultValue: 'anyone' }, campaign: may(T.STRING(80)), influencer: may(T.STRING(80)),
        max_redemptions: may(T.INTEGER), redeemed: { type: T.INTEGER, allowNull: false, defaultValue: 0 }, expires_at: may(T.DATE),
        active: { type: T.BOOLEAN, allowNull: false, defaultValue: true }, created_by: need(T.STRING(64)), provider_offer_id: may(T.STRING(80)),
    }, options('media_research_coupons')),
    MediaResearchCouponRedemption: sequelize.define('media_research_coupon_redemptions', {
        id, coupon_id: need(T.INTEGER), user_id: need(T.STRING(64)), grant_id: may(T.INTEGER),
    }, options('media_research_coupon_redemptions', [{ unique: true, fields: ['coupon_id', 'user_id'] }, { fields: ['user_id'] }])),
    MediaResearchRiskReport: sequelize.define('media_research_risk_reports', {
        id, user_id: need(T.STRING(64)), project: may(T.STRING(120)), title: need(T.STRING(200)), words: { type: T.INTEGER, allowNull: false, defaultValue: 0 },
        fingerprint: may(T.JSONB), result: need(T.JSONB), attention: need(T.STRING(20)), policy_version: need(T.STRING(20)),
    }, options('media_research_risk_reports', [{ fields: ['user_id', 'created_at'] }])),
    MediaResearchRight: sequelize.define('media_research_rights', {
        id, user_id: need(T.STRING(64)), project: may(T.STRING(120)), kind: need(T.STRING(12)), title: need(T.STRING(200)), source: may(T.STRING(200)),
        license: may(T.STRING(120)), license_url: may(T.STRING(400)), proof: may(T.STRING(1000)), expires_on: may(T.DATEONLY),
    }, options('media_research_rights', [{ fields: ['user_id', 'project'] }])),
    MediaResearchPolicyEvent: sequelize.define('media_research_policy_events', {
        id, user_id: need(T.STRING(64)), kind: need(T.STRING(16)), happened_on: need(T.DATEONLY), video: may(T.STRING(200)),
        status: { type: T.STRING(16), allowNull: false, defaultValue: 'open' }, notes: may(T.STRING(1000)),
    }, options('media_research_policy_events', [{ fields: ['user_id', 'happened_on'] }])),
    MediaResearchWorkspace: sequelize.define('media_research_workspaces', {
        id, owner_id: need(T.STRING(64)), name: need(T.STRING(80)), personal: { type: T.BOOLEAN, allowNull: false, defaultValue: false },
        require_approval: { type: T.BOOLEAN, allowNull: false, defaultValue: false },
    }, options('media_research_workspaces', [{ fields: ['owner_id'] }])),
    MediaResearchMember: sequelize.define('media_research_members', {
        id, workspace_id: need(T.INTEGER), user_id: need(T.STRING(64)), role: need(T.STRING(10)), display_name: need(T.STRING(60)),
    }, options('media_research_members', [{ unique: true, fields: ['workspace_id', 'user_id'] }, { fields: ['user_id'] }])),
    MediaResearchInvite: sequelize.define('media_research_invites', {
        id, workspace_id: need(T.INTEGER), code: { type: T.STRING(40), allowNull: false, unique: true }, role: need(T.STRING(10)), created_by: need(T.STRING(64)),
        expires_at: need(T.DATE), used_by: may(T.STRING(64)), used_at: may(T.DATE),
    }, options('media_research_invites')),
    MediaResearchContent: sequelize.define('media_research_content', {
        id, workspace_id: need(T.INTEGER), created_by: need(T.STRING(64)), title: need(T.STRING(200)), kind: { type: T.STRING(10), allowNull: false, defaultValue: 'video' },
        status: { type: T.STRING(12), allowNull: false, defaultValue: 'idea' }, is_template: { type: T.BOOLEAN, allowNull: false, defaultValue: false },
        connection_id: may(T.INTEGER), notes: may(T.STRING(5000)), script: may(T.TEXT), description: may(T.STRING(5000)),
        tags: { type: T.JSONB, allowNull: false, defaultValue: [] }, checklist: { type: T.JSONB, allowNull: false, defaultValue: [] }, targets: { type: T.JSONB, allowNull: false, defaultValue: [] },
        due_on: may(T.DATEONLY), publish_on: may(T.DATEONLY), published_on: may(T.DATEONLY), published_url: may(T.STRING(500)), assignee_id: may(T.STRING(64)),
        approval: { type: T.STRING(18), allowNull: false, defaultValue: 'none' }, approval_by: may(T.STRING(64)), approval_at: may(T.DATE),
    }, options('media_research_content', [{ fields: ['workspace_id', 'status'] }, { fields: ['workspace_id', 'publish_on', 'due_on'] }])),
    MediaResearchComment: sequelize.define('media_research_comments', {
        id, content_id: need(T.INTEGER), user_id: need(T.STRING(64)), body: need(T.STRING(2000)), kind: { type: T.STRING(10), allowNull: false, defaultValue: 'comment' },
    }, options('media_research_comments', [{ fields: ['content_id', 'created_at'] }])),
    MediaResearchBusiness: sequelize.define('media_research_business', {
        user_id: { type: T.STRING(64), primaryKey: true }, legal_name: may(T.STRING(160)), address: may(T.STRING(500)), tax_id: may(T.STRING(60)),
        payment_instructions: may(T.STRING(600)), default_currency: { type: T.STRING(3), allowNull: false, defaultValue: 'USD' }, next_invoice_no: { type: T.INTEGER, allowNull: false, defaultValue: 1 },
    }, options('media_research_business')),
    MediaResearchDeal: sequelize.define('media_research_deals', {
        id, user_id: need(T.STRING(64)), brand_name: need(T.STRING(160)), title: need(T.STRING(200)), status: { type: T.STRING(12), allowNull: false, defaultValue: 'lead' },
        currency: need(T.STRING(3)), fee_minor: may(T.BIGINT), source: { type: T.STRING(16), allowNull: false, defaultValue: 'manual' }, source_ref: may(T.STRING(40)),
        due_on: may(T.DATEONLY), deliverables: { type: T.JSONB, allowNull: false, defaultValue: [] }, notes: may(T.STRING(3000)),
    }, options('media_research_deals', [{ fields: ['user_id', 'status'] }])),
    MediaResearchInvoice: sequelize.define('media_research_invoices', {
        id, user_id: need(T.STRING(64)), deal_id: may(T.INTEGER), number: need(T.STRING(20)), client_name: need(T.STRING(160)), client_address: may(T.STRING(500)),
        currency: need(T.STRING(3)), lines: need(T.JSONB), tax_label: may(T.STRING(30)), tax_bps: { type: T.INTEGER, allowNull: false, defaultValue: 0 },
        subtotal_minor: need(T.BIGINT), tax_minor: need(T.BIGINT), total_minor: need(T.BIGINT), issue_on: need(T.DATEONLY), due_on: may(T.DATEONLY),
        status: { type: T.STRING(8), allowNull: false, defaultValue: 'draft' }, notes: may(T.STRING(1000)), seller: need(T.JSONB),
    }, options('media_research_invoices', [{ unique: true, fields: ['user_id', 'number'] }])),
    MediaResearchPayment: sequelize.define('media_research_payments', {
        id, user_id: need(T.STRING(64)), deal_id: may(T.INTEGER), invoice_id: may(T.INTEGER), amount_minor: need(T.BIGINT), currency: need(T.STRING(3)),
        received_on: need(T.DATEONLY), method: may(T.STRING(40)), reference: may(T.STRING(80)), note: may(T.STRING(300)),
    }, options('media_research_payments', [{ fields: ['user_id', 'received_on'] }])),
    MediaResearchKit: sequelize.define('media_research_kits', {
        user_id: { type: T.STRING(64), primaryKey: true }, handle: { type: T.STRING(30), allowNull: false, unique: true }, published: { type: T.BOOLEAN, allowNull: false, defaultValue: false },
        display_name: need(T.STRING(80)), tagline: may(T.STRING(140)), bio: may(T.STRING(1500)), country: may(T.STRING(2)),
        languages: { type: T.JSONB, allowNull: false, defaultValue: [] }, categories: { type: T.JSONB, allowNull: false, defaultValue: [] },
        availability: { type: T.STRING(8), allowNull: false, defaultValue: 'open' }, links: { type: T.JSONB, allowNull: false, defaultValue: [] },
        past_work: { type: T.JSONB, allowNull: false, defaultValue: [] }, rates: { type: T.JSONB, allowNull: false, defaultValue: [] }, show_connections: { type: T.JSONB, allowNull: false, defaultValue: [] },
    }, options('media_research_kits')),
    MediaResearchKitEnquiry: sequelize.define('media_research_kit_enquiries', {
        id, kit_user_id: need(T.STRING(64)), from_name: need(T.STRING(100)), from_email: need(T.STRING(254)), company: may(T.STRING(120)), budget_note: may(T.STRING(120)),
        message: need(T.STRING(2000)), status: { type: T.STRING(8), allowNull: false, defaultValue: 'new' }, ip_hash: may(T.STRING(64)),
    }, options('media_research_kit_enquiries', [{ fields: ['kit_user_id', 'created_at'] }])),
    // One row per day (Pacific time, when YouTube resets its allowances): units and searches used.
    MediaResearchQuota: sequelize.define('media_research_quota', {
        day: { type: T.DATEONLY, primaryKey: true }, used: { type: T.INTEGER, allowNull: false, defaultValue: 0 },
        public_used: { type: T.INTEGER, allowNull: false, defaultValue: 0 },
        searches: { type: T.INTEGER, allowNull: false, defaultValue: 0 },
        public_searches: { type: T.INTEGER, allowNull: false, defaultValue: 0 },
    }, { schema: 'brand', tableName: 'media_research_quota', timestamps: false }),
});
