'use strict';
// Stores that sell in US dollars only.
const HELL_ROAD = process.env.MARKETPLACE_STORE_ID || '84d4dedc-be2e-43d7-adf3-82d54e7bdb2c';
const isUsdStore = (storeId) => storeId === HELL_ROAD;
module.exports = { isUsdStore };
