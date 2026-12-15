'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const { createAuthMiddleware } = require('@baalvion/auth-node');
const config = require('../config');
const { one, tx, audit, fail, HttpError } = require('./core');

const verifyToken = createAuthMiddleware({
  jwksUri: config.jwt.jwksUri,
  issuer: config.jwt.issuer,
  audience: config.jwt.audience,
  staticPublicKey: config.jwt.publicKey,
});
// A request that came in with an API key was already checked by routes/developer.js, which alone sets viaApiKey.
const verify = (req, res, next) => (req.viaApiKey === true ? next() : verifyToken(req, res, next));

const signedIn = (req, res, next) =>
  verify(req, res, (err) => (err ? next(new HttpError(401, 'UNAUTHORIZED', 'Please sign in again')) : next()));

// The login token carries neither the email address nor whether a second factor is set up, so ask
// the login service. Null when it cannot say, so every check that uses this fails closed.
const loginProfile = async (req) => {
  try {
    const res = await fetch(`${config.authApiUrl}/me`, { headers: { Authorization: req.headers.authorization }, signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const json = await res.json();
    return json.data || json;
  } catch (err) {
    console.error(JSON.stringify({ level: 'error', message: `login service check failed: ${err.message}` }));
    return null;
  }
};
const hasMfa = async (req) => (await loginProfile(req))?.mfaEnabled === true;

// Someone invited by email becomes staff the first time they sign in with that address, verified.
const acceptInvite = async (req) => {
  const email = (await loginProfile(req))?.email?.toLowerCase();
  if (!email) return undefined;
  return tx(async (t) => {
    const invite = await t.one('DELETE FROM ctmarket.staff_invites WHERE email=$1 AND expires_at>now() RETURNING name, role', [email]);
    if (!invite) return undefined;
    await t.q('INSERT INTO ctmarket.staff (user_id, name, role) VALUES ($1,$2,$3) ON CONFLICT (user_id) DO UPDATE SET name=$2, role=$3',
      [req.auth.userId, invite.name, invite.role]);
    await audit(t, req.auth.userId, 'staff.joined', `user:${req.auth.userId}`, { role: invite.role });
    return invite.role;
  });
};

// Staff = a platform super admin, or a person listed in ctmarket.staff.
const staff = (...allowed) => async (req, res, next) => {
  const roles = req.auth.roles || [];
  let role = roles.includes('super_admin') ? 'admin' : null;
  if (!role) role = (await one('SELECT role FROM ctmarket.staff WHERE user_id=$1', [req.auth.userId]))?.role;
  if (!role && req.auth.emailVerified === true && !req.auth.isImpersonation) role = await acceptInvite(req);
  if (!role) return next(new HttpError(403, 'NOT_STAFF', 'This page is for Control The Market staff'));
  if (allowed.length && role !== 'admin' && !allowed.includes(role)) {
    return next(new HttpError(403, 'ROLE', `Only ${allowed.join(' or ')} staff can do this`));
  }
  if (config.requireStaffMfa && !(await hasMfa(req))) {
    return next(new HttpError(403, 'MFA_REQUIRED', 'Set up two-factor sign-in under Security first'));
  }
  // Someone impersonating a staff member may look, never act.
  if (req.auth.isImpersonation && req.method !== 'GET') return next(new HttpError(403, 'IMPERSONATION', 'Changes are not allowed while impersonating'));
  req.staffRole = role;
  return next();
};

// Said the way a person filling in the form would understand it.
const explain = (issue) => {
  const field = String(issue.path[0] ?? 'value');
  const money = /_(paise|minor)$/.test(field);
  const label = field.replace(/_(paise|minor)$/, '').replace(/_/g, ' ').replace(/^./, (l) => l.toUpperCase());
  const amount = (n) => (money ? (n / 100).toLocaleString('en-IN') : n);
  if (/received undefined/.test(issue.message)) return `${label} is required`;
  const small = issue.code === 'too_small';
  if (!small && issue.code !== 'too_big') return `${label}: ${issue.message}`;
  const n = small ? issue.minimum : issue.maximum;
  if (issue.origin === 'string') return small && n === 1 ? `${label} is required` : `${label} must be ${small ? 'at least' : 'at most'} ${n} characters`;
  if (issue.origin === 'array') return `${label}: choose ${small ? 'at least' : 'at most'} ${n}`;
  return `${label} must be ${small ? 'at least' : 'at most'} ${amount(n)}`;
};

const body = (schema, req) => {
  const result = z.object(schema).safeParse(req.body ?? {});
  if (!result.success) {
    fail(400, 'INVALID', explain(result.error.issues[0]));
  }
  return result.data;
};

const id = (value) => {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1) fail(404, 'NOT_FOUND', 'Not found');
  return n;
};

const limit = (windowMinutes, max) => rateLimit({
  windowMs: windowMinutes * 60_000,
  max,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again later.' } },
});

const text = (max, min = 1) => z.string().trim().min(min).max(max);
const webUrl = z.string().trim().url().max(500).refine((u) => /^https?:\/\//i.test(u), 'must start with http:// or https://');
const router = () => express.Router();

module.exports = { loginProfile, signedIn, staff, body, id, limit, text, webUrl, router, z };
