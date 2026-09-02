'use strict';

// SMS delivery adapter.
//
// This service has NO SMS provider configured, and this adapter deliberately does not invent
// one. It fails with a clear configuration error instead.
//
// The alternative — logging the code to the console and reporting success — is the thing the
// brief rules out, and rightly: the claimant would be told to check their phone for a message
// that was never sent, and the claim would stall with nobody able to see why. An honest 503 is
// recoverable; a false success is not.
//
// The wiring below is complete except for the credentials. `auth-service/utils/sms.js` already
// speaks Twilio and a generic webhook gateway; when SMS is enabled for the directory, the
// right move is to promote that into a shared package and have this adapter call it, rather
// than growing a second Twilio client here.

const name = 'sms';

class DeliveryConfigurationError extends Error {
    constructor(message) {
        super(message);
        this.code = 'SMS_NOT_CONFIGURED';
        // Retryable once an operator configures it; not the claimant's fault.
        this.status = 503;
    }
}

function assertConfigured() {
    const webhookUrl = process.env.DIRECTORY_SMS_WEBHOOK_URL;
    const twilioSid = process.env.DIRECTORY_SMS_TWILIO_ACCOUNT_SID;
    if (!webhookUrl && !twilioSid) {
        throw new DeliveryConfigurationError(
            'SMS delivery is selected but no SMS provider is configured for the directory. '
            + 'Set DIRECTORY_SMS_WEBHOOK_URL (generic gateway) or the DIRECTORY_SMS_TWILIO_* variables.',
        );
    }
}

/**
 * Generic webhook gateway: POSTs { to, body } to an operator-supplied endpoint.
 *
 * Chosen as the first implementation because it is vendor-neutral — an aggregator, an internal
 * gateway or a Twilio proxy all fit behind it, so enabling SMS does not commit the directory
 * to one vendor's SDK.
 */
async function sendViaWebhook({ destination, body }) {
    const url = process.env.DIRECTORY_SMS_WEBHOOK_URL;
    const token = process.env.DIRECTORY_SMS_WEBHOOK_TOKEN;
    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ to: destination, body }),
    });
    if (!response.ok) {
        // The provider's response body may echo the message. Only the status code is
        // propagated, so a code cannot reach a log or an error message through this path.
        const err = new Error(`SMS gateway rejected the message (HTTP ${response.status})`);
        err.code = 'SMS_DELIVERY_FAILED';
        err.status = 502;
        throw err;
    }
    return { delivered: true, providerMessageId: null };
}

async function sendCode({ destination, code, ttlMinutes }) {
    assertConfigured();
    const body = `Imperialpedia verification code: ${code}. Expires in ${ttlMinutes} minutes. `
        + 'This confirms your contact details; a reviewer still checks your claim.';
    return sendViaWebhook({ destination, body });
}

async function sendNotification({ destination, body }) {
    assertConfigured();
    return sendViaWebhook({ destination, body });
}

module.exports = { name, sendCode, sendNotification, assertConfigured, DeliveryConfigurationError };
