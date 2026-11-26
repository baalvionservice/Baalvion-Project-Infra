'use strict';
// The login token does not say whether a second factor is set up, so ask the login service.
// Enabled with STAFF_REQUIRE_MFA=true and AUTH_API_URL (…/v1/auth). Fails closed.
const cache = new Map();
const TTL = 60_000;

const required = () => process.env.STAFF_REQUIRE_MFA === 'true';

const hasMfa = async (req, fetcher = fetch) => {
    const key = `${req.auth.userId}:${req.auth.sessionId}`;
    const hit = cache.get(key);
    if (hit && hit > Date.now()) return true;
    try {
        const response = await fetcher(`${process.env.AUTH_API_URL}/me`, {
            headers: { Authorization: req.headers.authorization },
            signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) return false;
        const body = await response.json();
        if ((body.data || body).mfaEnabled !== true) return false;
    } catch (err) {
        console.error('[BrandConnector] could not check two-factor status:', err.message);
        return false;
    }
    if (cache.size > 5000) cache.clear();
    // Only success is remembered, so setting it up takes effect at once.
    cache.set(key, Date.now() + TTL);
    return true;
};

module.exports = { required, hasMfa };
