'use strict';

// Development and test delivery provider.
//
// It RECORDS what would have been sent and delivers nothing. Two rules make it safe:
//
//   1. It refuses to run in production. A misconfigured deployment silently "delivering"
//      through a fake provider would leave every claimant waiting for a code that never
//      arrives, while the system reported success — the worst possible failure mode.
//
//   2. The recorded code is readable ONLY from this module, in-process. It is never returned
//      through the delivery result, so it cannot leak into an API response by a caller
//      forgetting to strip it. A test reaches in here deliberately; a controller cannot.

const name = 'fake';

// Bounded so a long test run cannot grow it without limit.
const MAX_RECORDED = 100;
const sent = [];

function assertNotProduction() {
    if (process.env.NODE_ENV === 'production') {
        throw Object.assign(
            new Error('The fake delivery provider must never be used in production'),
            { code: 'FAKE_PROVIDER_IN_PRODUCTION', status: 500 },
        );
    }
}

/**
 * "Sends" a code. The return value deliberately omits the code — the caller gets a masked
 * destination and a delivery id, exactly as a real provider would give it.
 */
async function sendCode({ channel, destination, code, claimId, businessName }) {
    assertNotProduction();
    sent.push({
        channel, destination, code, claimId, businessName, sentAt: new Date(),
    });
    if (sent.length > MAX_RECORDED) sent.shift();
    return { delivered: true, providerMessageId: `fake-${sent.length}-${Date.now()}` };
}

async function sendNotification({ channel, destination, subject, body }) {
    assertNotProduction();
    sent.push({ channel, destination, subject, body, notification: true, sentAt: new Date() });
    if (sent.length > MAX_RECORDED) sent.shift();
    return { delivered: true, providerMessageId: `fake-notification-${Date.now()}` };
}

// --- test inspection --------------------------------------------------------------------
// Used by suites to assert a message would have been sent, and to obtain the code so the
// verification step can be exercised. Never reachable from a controller.
const inbox = () => [...sent];
const lastMessage = () => sent[sent.length - 1] || null;
const codeForClaim = (claimId) => {
    for (let i = sent.length - 1; i >= 0; i -= 1) {
        if (sent[i].claimId === claimId && sent[i].code) return sent[i].code;
    }
    return null;
};
const clear = () => { sent.length = 0; };

module.exports = { name, sendCode, sendNotification, inbox, lastMessage, codeForClaim, clear };
