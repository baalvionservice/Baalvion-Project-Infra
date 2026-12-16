'use strict';
// The Hell Road marketplace sells in US dollars only; a price saved in another currency would be charged as dollars.
const config = require('../config/appConfig');
const { AppError } = require('../utils/errors');

function assertStoreCurrency(storeId, currencyCode) {
    if (storeId === config.marketplace.defaultStoreId && currencyCode && String(currencyCode).toUpperCase() !== 'USD') {
        throw new AppError('VALIDATION_ERROR', 'Prices in this marketplace are in US dollars (USD).', 400);
    }
}

module.exports = { assertStoreCurrency };
