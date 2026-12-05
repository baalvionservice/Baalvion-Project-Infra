'use strict';
const config = require('../config/appConfig');

/** The paid plans. Prices are in US cents; a year costs ten months. */
const PAID = {
    owner: { label: 'Business', monthCents: 1900, sites: 3, pages: 500, auditsPerDay: 20, leadsPerMonth: 100 },
    agency: { label: 'Agency', monthCents: 4900, sites: 15, pages: 500, auditsPerDay: 100, leadsPerMonth: null },
    agencyPro: { label: 'Agency Pro', monthCents: 9900, sites: 50, pages: 500, auditsPerDay: 300, leadsPerMonth: null },
};
const PERIODS = { month: { days: 30, months: 1 }, year: { days: 365, months: 10 } };

const free = () => ({ label: 'Free', monthCents: 0, ...config.signup });

// Own keys only: a plain lookup would accept "__proto__".
const paidPlan = (key) => (Object.hasOwn(PAID, key) ? PAID[key] : null);
const priceCents = (key, period) => PAID[key].monthCents * PERIODS[period].months;

module.exports = { PAID, PERIODS, free, paidPlan, priceCents };
