'use strict';

/** The product name shown in lifecycle emails ("Verify your … account"). Unlisted brands read as plain Baalvion. */
const ACCOUNT_NAMES = {
    'brand-connector': 'Baalvion Media',
    'media-admin': 'Baalvion Media Network',
    research: 'Baalvion Research',
    rankdesk: 'Baalvion RankDesk',
    ctm: 'Control The Market',
};

const accountName = (brand) => ACCOUNT_NAMES[brand] || 'Baalvion';

/** The "From" display name, only for products that have their own. Others keep the platform default. */
const SENDER_NAMES = { rankdesk: 'Baalvion RankDesk', ctm: 'Control The Market' };
const senderName = (brand) => SENDER_NAMES[brand] || undefined;

module.exports = { accountName, senderName, ACCOUNT_NAMES };
