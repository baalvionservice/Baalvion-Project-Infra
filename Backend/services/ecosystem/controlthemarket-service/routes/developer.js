'use strict';
// Developer API. A company's owner creates keys in the brand portal; a program sends the key as
// "Authorization: Bearer ctm_..." to /v1/api/... A key can do what the brand portal does for campaigns,
// videos and versions, and nothing about money, team or company details.
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const { q, one, fail, found, audit, db, HttpError } = require('../lib/core');
const { router, signedIn, body, id, limit, text } = require('../lib/http');
const { requireOwner } = require('../lib/brands');

const hash = (key) => crypto.createHash('sha256').update(key).digest('hex');
const MAX_KEYS = 5;

// ---- The owner's side: create, list and revoke keys (signed in on the website) ----
const manage = router();
manage.use(limit(1, 240), signedIn);

manage.get('/', async (req, res) => {
  const brand = await requireOwner(req);
  res.json(await q('SELECT id, name, prefix, created_at, last_used_at, revoked_at FROM ctmarket.api_keys WHERE brand_id=$1 ORDER BY id DESC', [brand.id]));
});
manage.post('/', limit(60, 20), async (req, res) => {
  const brand = await requireOwner(req);
  const { name } = body({ name: text(60) }, req);
  const { n } = await one('SELECT count(*)::int AS n FROM ctmarket.api_keys WHERE brand_id=$1 AND revoked_at IS NULL', [brand.id]);
  if (n >= MAX_KEYS) fail(409, 'TOO_MANY', `You can have ${MAX_KEYS} keys at a time. Revoke one first.`);
  const key = `ctm_${crypto.randomBytes(32).toString('base64url')}`;
  const row = await one('INSERT INTO ctmarket.api_keys (brand_id, name, prefix, key_hash, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id, name, prefix, created_at',
    [brand.id, name, key.slice(0, 10), hash(key), req.auth.userId]);
  await audit(db, req.auth.userId, 'api_key.created', `api_key:${row.id}`);
  // The key is shown this once. Only its hash is kept.
  res.status(201).json({ ...row, key });
});
manage.delete('/:id', limit(60, 30), async (req, res) => {
  const brand = await requireOwner(req);
  found(await one('UPDATE ctmarket.api_keys SET revoked_at=now() WHERE id=$1 AND brand_id=$2 AND revoked_at IS NULL RETURNING id', [id(req.params.id), brand.id]), 'Key');
  await audit(db, req.auth.userId, 'api_key.revoked', `api_key:${req.params.id}`);
  res.json({ revoked: true });
});

// ---- The program's side ----
// What a key may call, and which portal route does the work. The portal checks that the thing belongs to the company.
const NUM = '(\\d{1,12})';
const ROUTES = [
  ['GET', /^\/credits$/, '/v1/brand'],
  ['GET', /^\/campaigns$/, '/v1/brand'],
  ['POST', /^\/campaigns$/, '/v1/brand'],
  ['GET', new RegExp(`^/campaigns/${NUM}$`), '/v1/brand'],
  ['GET', new RegExp(`^/campaigns/${NUM}/videos$`), '/v1/brand'],
  ['POST', new RegExp(`^/campaigns/${NUM}/videos$`), '/v1/brand'],
  ['DELETE', new RegExp(`^/campaigns/${NUM}/videos/${NUM}$`), '/v1/brand'],
  ['POST', new RegExp(`^/campaigns/${NUM}/videos/${NUM}/versions$`), '/v1/brand'],
  ['POST', new RegExp(`^/campaigns/${NUM}/versions/review$`), '/v1/brand'],
  ['GET', new RegExp(`^/versions/${NUM}/file$`), '/v1'],
  ['GET', new RegExp(`^/videos/${NUM}/file$`), '/v1'],
];

const perKey = rateLimit({
  windowMs: 60_000, max: 60, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => `key:${req.apiKeyId}`,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many requests. The limit is 60 a minute for each key.' } },
});
const perAddress = limit(1, 300);

const authenticate = async (req) => {
  const given = /^Bearer (ctm_[A-Za-z0-9_-]{20,80})$/.exec(req.headers.authorization || '')?.[1];
  if (!given) throw new HttpError(401, 'UNAUTHORIZED', 'Send your API key as: Authorization: Bearer ctm_...');
  const row = await one(
    `SELECT k.id, b.owner_user_id FROM ctmarket.api_keys k JOIN ctmarket.brands b ON b.id=k.brand_id
     WHERE k.key_hash=$1 AND k.revoked_at IS NULL`, [hash(given)]);
  if (!row) throw new HttpError(401, 'UNAUTHORIZED', 'That API key is not valid, or it was revoked');
  one('UPDATE ctmarket.api_keys SET last_used_at=now() WHERE id=$1 AND (last_used_at IS NULL OR last_used_at < now() - interval \'1 minute\') RETURNING id', [row.id]).catch(() => null);
  return row;
};

/** Carries a repeated request out once. The first reply is kept for a day and sent again. */
const idempotent = async (req, res, keyId) => {
  const given = req.headers['idempotency-key'];
  if (!given || !['POST', 'DELETE'].includes(req.method)) return 'go';
  if (typeof given !== 'string' || given.length < 8 || given.length > 100) throw new HttpError(400, 'INVALID', 'Idempotency-Key must be 8 to 100 characters');
  const what = `${req.method} ${req.path} ${hash(JSON.stringify(req.body ?? {}))}`;
  if (Math.random() < 0.02) await q("DELETE FROM ctmarket.api_idempotency WHERE created_at < now() - interval '24 hours'");
  const fresh = await one('INSERT INTO ctmarket.api_idempotency (key_id, idem_key, request) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING key_id', [keyId, given, what]);
  if (!fresh) {
    const old = await one('SELECT * FROM ctmarket.api_idempotency WHERE key_id=$1 AND idem_key=$2', [keyId, given]);
    if (old.request !== what) throw new HttpError(422, 'IDEMPOTENCY_MISMATCH', 'That Idempotency-Key was already used for a different request');
    if (old.status === null) throw new HttpError(409, 'IN_PROGRESS', 'The first request with this Idempotency-Key is still running');
    res.set('Idempotent-Replay', 'true').status(old.status).json(old.response);
    return 'replayed';
  }
  const send = res.json.bind(res);
  res.json = (payload) => {
    const done = res.statusCode >= 200 && res.statusCode < 300
      ? q('UPDATE ctmarket.api_idempotency SET status=$3, response=$4 WHERE key_id=$1 AND idem_key=$2', [keyId, given, res.statusCode, JSON.stringify(payload)])
      : q('DELETE FROM ctmarket.api_idempotency WHERE key_id=$1 AND idem_key=$2', [keyId, given]);
    done.catch(() => null);
    return send(payload);
  };
  return 'go';
};

/** Runs before the portal routes. A call to /v1/api/... becomes the matching portal call, signed in as the company. */
const gate = (req, res, next) => {
  if (!req.path.startsWith('/v1/api/')) return next();
  const path = req.path.slice('/v1/api'.length);
  perAddress(req, res, async (limited) => {
    if (limited) return next(limited);
    try {
      const target = ROUTES.find(([method, pattern]) => method === req.method && pattern.test(path));
      const row = await authenticate(req);
      if (!target) throw new HttpError(404, 'NOT_FOUND', 'No such API call');
      req.apiKeyId = row.id;
      return perKey(req, res, async (over) => {
        if (over) return next(over);
        try {
          req.auth = { userId: row.owner_user_id, roles: [], emailVerified: true, viaApiKey: row.id };
          req.viaApiKey = true;
          if (await idempotent(req, res, row.id) === 'replayed') return undefined;
          req.url = `${target[2]}${path}${req.url.slice(req.path.length)}`;
          return next();
        } catch (err) { return next(err); }
      });
    } catch (err) { return next(err); }
  });
  return undefined;
};

module.exports = { manage, gate };
