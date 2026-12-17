'use strict';
const express = require('express');
const helmet = require('helmet');
const config = require('./config');
const { pool, q, HttpError } = require('./lib/core');
const { router, signedIn, limit, loginProfile } = require('./lib/http');

const app = express();
app.set('trust proxy', config.trustProxyHops);
app.disable('x-powered-by');
app.use(helmet());
const studio = require('./routes/studio');
// Before the JSON reader: the signature is over the raw bytes.
app.post('/v1/public/payments/webhook', limit(1, 300), studio.webhook);
app.use(express.json({ limit: '100kb' }));
app.use(limit(1, 600));

app.get('/health', async (req, res) => {
  await q('SELECT 1');
  res.json({ status: 'ok' });
});

const notifications = router();
notifications.get('/', signedIn, async (req, res) => {
  res.json(await q('SELECT id, title, body, read_at, created_at FROM ctmarket.notifications WHERE user_id=$1 ORDER BY id DESC LIMIT 50', [req.auth.userId]));
});
notifications.post('/read', signedIn, async (req, res) => {
  await q('UPDATE ctmarket.notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL', [req.auth.userId]);
  res.json({ read: true });
});

// So the portals can say what a new person still has to do, instead of failing when they save.
app.get('/v1/account', signedIn, async (req, res) => {
  const email_needed = config.requireVerifiedEmail && req.auth.emailVerified !== true;
  res.json({ email_needed, email: email_needed ? (await loginProfile(req))?.email ?? null : null });
});

const developer = require('./routes/developer');
app.use(developer.gate); // /v1/api/... with an API key becomes the matching portal call
app.use('/v1/brand/api-keys', developer.manage);
app.use('/v1', studio.router);
app.use('/v1/public', require('./routes/public'));
const affiliates = require('./routes/affiliates');
app.use('/v1/public/affiliates', affiliates.open);
app.use('/v1/affiliate', affiliates.me);
app.use('/v1/notifications', notifications);
const offers = require('./routes/offers');
app.use('/v1/creator/offers', offers.creator);
app.use('/v1/brand/offers', offers.brand);
app.use('/v1/brand/creators', offers.directory);
app.use('/v1/creator', require('./routes/creator'));
app.use('/v1/brand', require('./routes/brand'));
app.use('/v1/admin', require('./routes/admin'));

app.use((req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } }));
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (err instanceof HttpError) return res.status(err.status).json({ error: { code: err.code, message: err.message } });
  if (err.code === '23505') return res.status(409).json({ error: { code: 'DUPLICATE', message: 'That already exists' } });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: { code: 'INVALID', message: 'Invalid JSON' } });
  // Log the fault, not the request body: it may hold payout details.
  console.error(JSON.stringify({ level: 'error', path: req.path, code: err.code, message: err.message }));
  return res.status(500).json({ error: { code: 'INTERNAL', message: 'Something went wrong on our side' } });
});

if (require.main === module) {
  require('fs').mkdirSync(config.mediaDir, { recursive: true });
  const stopRender = require('./services/versions').startWorker();
  const stopPublish = require('./services/publishing').startWorker();
  const stopMail = require('./services/mail').startWorker();
  const stopCleanup = require('./services/cleanup').startWorker();
  const social = require('./services/social');
  if (social.anyEnabled()) {
    const keep = () => social.keepConnected().catch((err) => console.error(`renewal failed: ${err.message}`));
    setTimeout(keep, 60_000).unref();
    setInterval(keep, 24 * 3_600_000).unref();
    setInterval(() => social.syncViews().catch((err) => console.error(`view sync failed: ${err.message}`)), config.viewSyncHours * 3_600_000).unref();
  }
  const stopWorker = () => { stopRender(); stopPublish(); stopMail(); stopCleanup(); };
  const server = app.listen(config.port, config.host, () => console.log(`controlthemarket-service on ${config.host}:${config.port}`));
  const stop = () => stopWorker() || server.close(() => pool.end().then(() => process.exit(0)));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

module.exports = app;
