'use strict';
// Notices are sent only to the address the person signs in with, so nobody can point them at
// someone else's inbox by typing it into a profile. The login service is asked for it.
const { AppError } = require('../utils/errors');

/** The sign-in address. With no login service configured (tests, local work) the typed one is kept. */
const accountEmail = async (req, typed, fetcher = fetch) => {
    if (!process.env.AUTH_API_URL) return typed;
    try {
        const response = await fetcher(`${process.env.AUTH_API_URL}/me`, {
            headers: { Authorization: req.headers.authorization },
            signal: AbortSignal.timeout(5000),
        });
        if (response.ok) {
            const body = await response.json();
            const { email } = body.data || body;
            if (email) return email;
        }
    } catch (err) {
        console.error('[BrandConnector] could not read the account email:', err.message);
    }
    throw new AppError('UNAVAILABLE', 'We could not confirm your account just now. Please try again.', 503);
};

module.exports = { accountEmail };
