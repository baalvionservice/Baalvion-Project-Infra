'use strict';
// Notices are sent only to the address the person signs in with, so nobody can point them at
// someone else's inbox by typing it into a profile. The login service is asked for it.
const { AppError } = require('../utils/errors');

/**
 * The sign-in address and whether the person has proved they own it. With no login service
 * configured (tests, local work) the typed address is kept and counts as unproved.
 */
const accountOf = async (req, typed, fetcher = fetch) => {
    if (!process.env.AUTH_API_URL) return { email: typed, verified: false };
    try {
        const response = await fetcher(`${process.env.AUTH_API_URL}/me`, {
            headers: { Authorization: req.headers.authorization },
            signal: AbortSignal.timeout(5000),
        });
        if (response.ok) {
            const body = await response.json();
            const { email, emailVerified } = body.data || body;
            // Off until the verification email has been tested on the live site.
            if (email && process.env.MEDIA_REQUIRE_VERIFIED_EMAIL === 'true' && emailVerified !== true) {
                throw new AppError('EMAIL_NOT_VERIFIED', 'Please verify your email address first. Check your inbox.', 403);
            }
            if (email) return { email, verified: emailVerified === true };
        }
    } catch (err) {
        if (err instanceof AppError) throw err;
        console.error('[BrandConnector] could not read the account email:', err.message);
    }
    throw new AppError('UNAVAILABLE', 'We could not confirm your account just now. Please try again.', 503);
};

/** The sign-in address. */
const accountEmail = async (req, typed, fetcher = fetch) => (await accountOf(req, typed, fetcher)).email;

module.exports = { accountEmail, accountOf };
