'use strict';
const { getEmailHub } = require('@baalvion/email');

/** Urgent-message emails are off unless switched on and the mail account is set up. */
function readAlertConfig(env = process.env) {
    return {
        ready: env.ALERT_EMAILS_ENABLED === 'true' && getEmailHub({ source: 'ai-sales-service', logger: { info() {}, warn() {}, error() {}, log() {} } }).isConfigured(),
        siteUrl: (env.SALES_SITE_URL || 'https://sales.baalvion.com').replace(/\/+$/, ''),
    };
}

module.exports = { readAlertConfig };
