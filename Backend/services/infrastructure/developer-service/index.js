'use strict';
require('@baalvion/telemetry/bootstrap');
const express = require('express');
const rateLimit = require('express-rate-limit');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');

const config = require('./config/appConfig');
const jwt = require('./config/jwt');
const redis = require('./config/redis');
const requestContext = require('./middleware/requestContext');
const v1Routes = require('./routes/v1');
const billingController = require('./controllers/billingController');
const { errorHandler, notFoundHandler } = require('./middleware/errorMiddleware');
const { startDeliveryWorker, stopDeliveryWorker } = require('./workers/deliveryWorker');
const { startEventConsumer, stopEventConsumer } = require('./consumers/eventConsumer');
const { seedEventTypes } = require('./services/eventRegistry');
const db = require('./models');
const logger = require('./utils/logger');
const { initGracefulShutdown, registerShutdown } = require('@baalvion/graceful-shutdown');

const app = express();
const server = http.createServer(app);

app.set('trust proxy', 1);
app.use(helmet());
// Global IP rate limiter (express-rate-limit, CodeQL-recognized) — generous DoS ceiling.
app.use(rateLimit({ windowMs: 60_000, max: Number(process.env.IP_RATE_LIMIT_MAX) || 1000, standardHeaders: true, legacyHeaders: false, message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests' } } }));
app.use(cors({ origin: config.corsOrigins, credentials: true }));
// Razorpay/Cashfree webhooks need the RAW body for signature verification — registered before
// express.json() below, which would otherwise consume and parse it first. Public (no
// authenticate/requireDeveloper): the provider calls these directly, authenticated only by signature.
app.post('/v1/billing/razorpay-webhook', express.raw({ type: 'application/json' }), billingController.handleRazorpayWebhook);
app.post('/v1/billing/cashfree-webhook', express.raw({ type: 'application/json' }), billingController.handleCashfreeWebhook);
// PayU has no signature header — it form-POSTs the result back (verified by reverse SHA-512
// hash), so this route needs urlencoded body parsing, not JSON.
app.post('/v1/billing/paypal-webhook', express.raw({ type: '*/*' }), billingController.handlePaypalWebhook);
app.get('/v1/billing/paypal-return', billingController.handlePaypalReturn);
app.get('/v1/billing/paypal-return/cancel', (req, res) => res.redirect(303, `${process.env.PAYPAL_REDIRECT_URL || 'https://signal.baalvion.com/dashboard/billing'}?paypal=cancelled`));
app.post('/v1/billing/payu-webhook', express.urlencoded({ extended: false }), billingController.handlePayuReturn);
app.use(express.json({ limit: '2mb' }));
app.use(requestContext);

app.get('/', (req, res) => res.json({ service: 'Baalvion Developer Platform', version: config.apiVersion, surface: ['api-keys', 'webhooks', 'openapi-catalog', 'sandbox'] }));
app.get('/health', (req, res) => res.json({
    status: 'ok', service: 'developer-service', timestamp: new Date().toISOString(),
    rs256: jwt.isRs256Enabled(), redis: redis.isAvailable() ? 'ok' : 'unavailable',
    webhookDelivery: config.webhooks.deliveryEnabled ? 'on' : 'off',
    eventConsumer: config.eventBus.consume ? 'on' : 'off',
}));

app.use('/v1', v1Routes);
app.use('/api/v1', v1Routes);
app.use(notFoundHandler);
app.use(errorHandler);

const start = async () => {
    try {
        await db.sequelize.authenticate();
        await db.sequelize.query(`CREATE SCHEMA IF NOT EXISTS ${config.db.schema}`);
        await db.sequelize.sync({ alter: false });
        await seedEventTypes();
        logger.info('[developer-service] DB ready');
    } catch (err) {
        logger.error({ err: err.message }, '[developer-service] DB init failed');
        process.exit(1);
    }

    await redis.connect();
    startDeliveryWorker();
    startEventConsumer().catch((err) => logger.error({ err: err.message }, 'event consumer crashed'));

    server.listen(config.port, () => logger.info(`[developer-service] running on port ${config.port} (RS256=${jwt.isRs256Enabled()})`));

    // Drain this service's payment outbox onto the event bus. Each service owns its own `pcl`
    // schema in its own database, so each needs its own relay — without it, plan payments record
    // correctly and reach nobody. A no-op unless PAYMENT_SPINE=true; a relay that cannot start
    // must never block boot, because the outbox is durable and drains once the cause is fixed.
    const paymentSpine = require('./services/paymentSpine');
    paymentSpine.startPaymentRelay();

    registerShutdown('payment-outbox', async () => { await paymentSpine.stopPaymentRelay(); });
    registerShutdown('delivery-worker', async () => { stopDeliveryWorker(); });
    registerShutdown('event-consumer', async () => { await stopEventConsumer(); });
    registerShutdown('redis', async () => { const r = require('./config/redis'); const c = (r.getClient && r.getClient()) || r.client || (typeof r.quit === 'function' ? r : null); if (c && c.quit) await c.quit(); });
    registerShutdown('db', async () => { if (db.sequelize && db.sequelize.close) await db.sequelize.close(); });
    initGracefulShutdown(server);
};

if (require.main === module) start();
module.exports = app;
