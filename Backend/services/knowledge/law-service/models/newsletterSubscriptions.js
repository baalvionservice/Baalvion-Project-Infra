'use strict';
module.exports = (sequelize, DataTypes) =>
    sequelize.define('NewsletterSubscription', {
        user_id: { type: DataTypes.TEXT, primaryKey: true },
        email: { type: DataTypes.STRING(255), allowNull: false },
        first_name: { type: DataTypes.STRING(120) },
        unsubscribe_token: { type: DataTypes.STRING(64), allowNull: false, unique: true },
        subscribed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
        subscribed_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
        unsubscribed_at: { type: DataTypes.DATE },
        last_sent_at: { type: DataTypes.DATE },
    }, { schema: 'legal', tableName: 'newsletter_subscriptions', underscored: true, timestamps: false });
