'use strict';
/**
 * ₹1 live payment test: proves the Razorpay key and webhook in the central key store work.
 *
 * A test payment buys nothing. Its order notes carry no orgId or planSlug, so no fulfilment path
 * can credit or activate anything from it; the webhook only records that it arrived. The button
 * switches itself off after TEST_UNTIL.
 */
const TEST_KIND = 'test';
const TEST_AMOUNT_MINOR = 100; // ₹1, fixed server-side
const TEST_CURRENCY = 'INR';
const TEST_UNTIL = Date.parse(process.env.PAYMENT_TEST_UNTIL || '2026-12-10T23:59:59Z');

const isOpen = (now = Date.now()) => Number.isFinite(TEST_UNTIL) && now < TEST_UNTIL;

const buildOrder = (auth, siteSlug) => ({
    provider: 'razorpay',
    method: 'CARD',
    amount: TEST_AMOUNT_MINOR,
    currency: TEST_CURRENCY,
    orderRef: `pxtest-${Date.now()}`,
    customer: { email: auth.email },
    metadata: { websiteSlug: siteSlug, kind: TEST_KIND, testOrgId: String(auth.orgId || '') },
});

module.exports = { TEST_KIND, TEST_AMOUNT_MINOR, TEST_CURRENCY, isOpen, buildOrder };
