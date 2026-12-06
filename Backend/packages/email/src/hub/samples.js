'use strict';

/** Realistic sample data for every template — used by admin preview/test-send and by the test suite. */
const U = 'https://baalvion.com/example';
const SAMPLES = {
    otp: { code: '482913', expiresMinutes: 10, purpose: 'sign in' },
    emailVerification: { verifyUrl: U, email: 'you@example.com' },
    welcome: { name: 'Asha', ctaUrl: U },
    passwordReset: { resetUrl: U, email: 'you@example.com', brandName: 'Baalvion', ipAddress: '203.0.113.7', requestedAt: new Date().toISOString(), expiresMinutes: 60 },
    loginAlert: { time: new Date().toISOString(), location: 'Mumbai, IN', device: 'Chrome on Windows', ip: '203.0.113.7', secureUrl: U },
    securityAlert: { reason: 'Several failed sign-in attempts', time: new Date().toISOString(), ip: '203.0.113.7', location: 'Mumbai, IN', secureUrl: U },
    orderConfirmation: { orderNumber: 'BV-1042', name: 'Asha', items: [{ name: 'Starter plan', quantity: 1, amount: '2,500' }], total: '2,500', currency: 'USD', orderUrl: U },
    invoice: { invoiceNumber: 'INV-2026-0042', name: 'Asha', items: [{ description: 'Research subscription', amount: '2,500' }], total: '2,500', currency: 'USD', invoiceUrl: U, status: 'Paid' },
    supportReply: { ticketId: 'T-2041', agentName: 'Riya', message: 'Thanks for reaching out — this is now resolved.', ticketUrl: U },
    newsletter: { subject: 'What is new at Baalvion', title: 'What is new', bodyHtml: '<p>Product updates this month.</p>', unsubscribeUrl: U },
    contributorInvitation: { acceptUrl: U, publication: 'Baalvion Research', roleName: 'Contributor', inviterName: 'Adarsh', email: 'you@example.com', expiresHours: 72 },
    siteAccessGranted: { sites: [{ name: 'Baalvion Research', url: U }], roleName: 'Editor', inviterName: 'Adarsh' },
    paymentReceipt: { amount: '2,500', currency: 'USD', description: 'Research subscription', reference: 'pay_XXXX', method: 'Card', paidAt: new Date().toISOString(), receiptUrl: U },
    paymentFailed: { amount: '2,500', currency: 'USD', description: 'Research subscription', reason: 'card declined', reference: 'pay_XXXX', retryUrl: U },
    subscriptionStarted: { plan: 'Research Pro', amount: '2,500', currency: 'USD', interval: 'year', renewsAt: new Date(Date.now() + 365 * 864e5).toISOString(), manageUrl: U },
    subscriptionRenewal: { plan: 'Research Pro', amount: '2,500', currency: 'USD', renewsAt: new Date(Date.now() + 7 * 864e5).toISOString(), manageUrl: U },
    subscriptionCancelled: { plan: 'Research Pro', endsAt: new Date(Date.now() + 20 * 864e5).toISOString(), resubscribeUrl: U },
    creditsPurchased: { credits: 500, balance: 640, amount: '49', currency: 'USD', reference: 'pay_XXXX', dashboardUrl: U },
    creditsLow: { balance: 12, threshold: 20, topUpUrl: U },
    aiGenerationReady: { title: 'Q3 market brief', kind: 'Report', requestedAt: new Date().toISOString(), creditsUsed: 5, resultUrl: U },
    teamInvitation: { orgName: 'Acme Trading', role: 'Admin', inviterName: 'Riya', inviteUrl: U, productName: 'Baalvion NetStack', expiresDays: 7 },
    notification: { title: 'Scheduled maintenance', message: 'The console will be briefly unavailable tonight.', details: [{ label: 'Window', value: '02:00–02:30 UTC' }], ctaUrl: U },
};
module.exports = { SAMPLES };
