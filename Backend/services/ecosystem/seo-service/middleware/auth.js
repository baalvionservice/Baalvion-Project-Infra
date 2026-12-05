'use strict';
const { createAuthMiddleware } = require('@baalvion/auth-node');
const config = require('../config/appConfig');
const team = require('../service/team');
const { forbidden } = require('../utils/errors');

const requireAuth = createAuthMiddleware({
    jwksUri: config.jwt.jwksUri,
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
    staticPublicKey: config.jwt.publicKey,
});

/** The email claim of a token that requireAuth has already verified. */
function emailOf(req) {
    if (req.auth.emailVerified === false) return null;
    const payload = (req.headers.authorization || '').split('.')[1];
    if (!payload) return null;
    try {
        const { email } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        return typeof email === 'string' ? email.toLowerCase() : null;
    } catch {
        return null;
    }
}

const isOperator = (req) => req.auth.roles.some((r) => config.operatorRoles.includes(r));

/** Access comes from this service's member list; platform staff are always admins. */
const identify = async (req, res, next) => {
    try {
        const userId = String(req.auth.userId);
        const operator = isOperator(req);
        if (operator) await team.rememberOperator(userId, emailOf(req));
        const member = await team.find(userId);
        const role = operator ? 'admin' : member?.active ? member.role : null;
        req.me = { userId, email: emailOf(req), role };
        return next();
    } catch (err) {
        return next(err);
    }
};

const allow = (...roles) => (req, res, next) => (
    roles.includes(req.me.role) ? next() : next(forbidden(req.me.role ? undefined : 'You are not on the SEO team. Ask an admin for an invitation.'))
);

module.exports = { requireAuth, identify, allow, emailOf };
