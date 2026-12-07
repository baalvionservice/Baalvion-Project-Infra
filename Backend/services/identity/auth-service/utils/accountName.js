'use strict';

/** The product name shown in lifecycle emails ("Verify your … account"). Unlisted brands read as plain Baalvion. */
const ACCOUNT_NAMES = {
    'brand-connector': 'Baalvion Media',
    'media-admin': 'Baalvion Media Network',
    research: 'Baalvion Research',
    rankdesk: 'Baalvion RankDesk',
};

const accountName = (brand) => ACCOUNT_NAMES[brand] || 'Baalvion';

module.exports = { accountName, ACCOUNT_NAMES };
