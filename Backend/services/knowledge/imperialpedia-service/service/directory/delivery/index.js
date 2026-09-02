'use strict';

const config = require('../../../config/directoryConfig');

// Provider-agnostic verification delivery.
//
// Callers ask for `deliver.sendCode(...)` and never learn which provider ran. There is no
// `if (provider === 'twilio')` anywhere outside an adapter — adding a vendor is a new file in
// this directory plus a registry entry, and nothing in the claim flow changes.
//
// Every provider implements:
//
//   sendCode({ channel, destination, code, claimId, businessName, ttlMinutes })
//     -> { delivered, providerMessageId }
//   sendNotification({ channel, destination, subject, body })
//     -> { delivered, providerMessageId }
//
// Both may throw. A throw means NOT DELIVERED, and the caller must leave the claim untouched —
// that contract is what keeps a delivery outage from corrupting claim state.

const PROVIDERS = {
    fake: () => require('./fakeProvider'),
    email: () => require('./emailProvider'),
    sms: () => require('./smsProvider'),
};

let _override = null;

/**
 * Resolves the configured provider.
 *
 * The default is 'fake', which refuses to run in production — so a production deployment that
 * forgot to configure delivery fails loudly on the first send instead of quietly pretending.
 */
function provider() {
    if (_override) return _override;
    const configured = config.verification.provider;
    const factory = PROVIDERS[configured];
    if (!factory) {
        throw new Error(
            `Unknown DIRECTORY_VERIFICATION_PROVIDER "${configured}". `
            + `Known providers: ${Object.keys(PROVIDERS).join(', ')}`,
        );
    }
    return factory();
}

/** Test seam — lets a suite inject a failing provider without touching the environment. */
function setProvider(next) { _override = next; }
function resetProvider() { _override = null; }

/**
 * Chooses the channel for a verification method.
 *
 * A method is what the claimant is proving; a channel is how the message travels. Keeping them
 * separate means an operator can move email verification onto a different transport without
 * the claim model changing.
 */
function channelFor(verificationMethod) {
    switch (verificationMethod) {
        case 'email_domain': return 'email';
        case 'phone_code': return 'sms';
        default: return null; // document_review / manual_review / provider_assisted send nothing
    }
}

/**
 * Masks a destination for display and audit.
 *
 * The unmasked value is never returned to a client or written to the claim row: a claimant who
 * cannot already see the business's contact details must not learn them by starting a claim.
 * Enough is shown for the right person to recognise which address or number was used.
 */
function maskDestination(destination, channel) {
    const value = String(destination || '');
    if (!value) return null;
    if (channel === 'email') {
        const [local, domain] = value.split('@');
        if (!domain) return '***';
        const head = local.slice(0, 1);
        return `${head}${'*'.repeat(Math.max(local.length - 1, 1))}@${domain}`;
    }
    // Phone: keep the last two digits only — enough to recognise, useless to dial.
    const digits = value.replace(/\D/g, '');
    if (digits.length <= 2) return '****';
    return `${'*'.repeat(Math.max(digits.length - 2, 4))}${digits.slice(-2)}`;
}

const sendCode = (payload) => provider().sendCode(payload);
const sendNotification = (payload) => provider().sendNotification(payload);
const providerName = () => provider().name;

module.exports = {
    PROVIDERS, provider, setProvider, resetProvider, providerName,
    channelFor, maskDestination, sendCode, sendNotification,
};
