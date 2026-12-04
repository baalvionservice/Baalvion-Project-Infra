'use strict';
const { loadConfig, isSesConfigured } = require('@baalvion/email');

/** Urgent-message emails are off unless switched on and the mail account is set up. */
function readAlertConfig(env = process.env) {
    return {
        ready: env.ALERT_EMAILS_ENABLED === 'true' && isSesConfigured(loadConfig()),
        siteUrl: (env.SALES_SITE_URL || 'https://sales.baalvion.com').replace(/\/+$/, ''),
    };
}

module.exports = { readAlertConfig };
