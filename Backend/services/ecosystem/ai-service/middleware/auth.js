'use strict';
// RS256 verification is delegated to @baalvion/auth-node (contract C3/C6). The browser never
// holds the token: the auth-gateway BFF swaps its session cookie for a Bearer on the way in.
const { createAuthMiddleware } = require('@baalvion/auth-node');
const config = require('../config/appConfig');
const users = require('../service/users');
const { AppError, unauthorized, forbidden } = require('../utils/errors');

const verify = createAuthMiddleware({
    jwksUri: config.jwt.jwksUri || undefined,
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
    staticPublicKey: config.jwt.publicKey,
});

async function attachActor(req) {
    const user = await users.provision(req.auth.userId);
    if (user.status !== 'ACTIVE') throw forbidden('This account is not active. Contact support.');
    req.actor = {
        userId: user.id,
        subject: req.auth.userId,
        roles: await users.rolesFor(user.id),
        emailVerified: req.auth.emailVerified,
        via: 'session',
    };
}

const requireAuth = (req, res, next) => verify(req, res, async (err) => {
    if (err) return next(new AppError((err.code || 'unauthorized').toUpperCase(), err.message || 'Sign in to continue.', err.status || 401));
    try {
        await attachActor(req);
        return next();
    } catch (e) {
        return next(e);
    }
});

const optionalAuth = (req, res, next) => {
    if (!(req.headers.authorization || '').startsWith('Bearer ')) {
        req.actor = null;
        return next();
    }
    return requireAuth(req, res, next);
};

// Spending money on someone else's behalf starts with knowing their email is real.
// `undefined` (a token minted before the claim existed) is let through unless configured otherwise.
const requireVerifiedEmail = (req, res, next) => {
    if (!req.actor) return next(unauthorized());
    if (req.actor.emailVerified === false || (config.requireEmailVerification && req.actor.emailVerified !== true && req.actor.via === 'session')) {
        return next(new AppError('EMAIL_UNVERIFIED', 'Verify your email address to continue.', 403));
    }
    return next();
};

const requireRole = (...roles) => (req, res, next) => {
    if (!req.actor) return next(unauthorized());
    if (!req.actor.roles.some((r) => r === 'admin' || roles.includes(r))) return next(forbidden());
    return next();
};

module.exports = { requireAuth, optionalAuth, requireVerifiedEmail, requireRole };
