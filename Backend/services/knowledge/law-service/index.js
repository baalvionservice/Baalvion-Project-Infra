'use strict';
require('@baalvion/telemetry/bootstrap');
const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

const config = require('./config/appConfig');
const requestContext = require('./middleware/requestContext');
const rateLimit = require('./middleware/rateLimit');
const v1Routes = require('./routes/v1');
const { errorHandler, notFoundHandler } = require('./middleware/errorMiddleware');
const db = require('./models');
const { runMigrations } = require('./db/migrate');
const { startBillingWorker, stopBillingWorker } = require('./service/billingWorker');
const { startIngestWorker, stopIngestWorker } = require('./service/ingestWorker');
const { startNewsletterWorker, stopNewsletterWorker } = require('./service/newsletter');
const realtime = require('./service/realtime');
const { metricsMiddleware, metricsHandler } = require('./middleware/metrics');
const { initGracefulShutdown, registerShutdown } = require('@baalvion/graceful-shutdown');

const app = express();
const server = http.createServer(app);

app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: config.corsOrigins, credentials: true }));
// Razorpay webhook needs the raw body for signature verification — register it BEFORE the
// JSON parser so its bytes aren't consumed/re-encoded.
const paymentController = require('./controller/paymentController');
app.post(['/v1/payments/webhook', '/api/v1/payments/webhook'], rateLimit(), express.raw({ type: '*/*' }), paymentController.webhookHandler);
// Cashfree also needs the raw body for HMAC verification. PayU has no signature header — it
// form-POSTs the result back, parsed fine by the urlencoded parser mounted just below.
app.post(['/v1/payments/cashfree-webhook', '/api/v1/payments/cashfree-webhook'], rateLimit(), express.raw({ type: '*/*' }), paymentController.cashfreeWebhookHandler);
app.use(express.urlencoded({ extended: true }));
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
app.use(requestContext);
app.use(metricsMiddleware);
app.use(rateLimit());

app.get('/', (req, res) => res.json({ service: 'Baalvion Law Service (Law Elite Network)', version: config.apiVersion }));
app.get('/health', (req, res) => res.json({ status: 'ok', service: 'law-service', port: config.port, timestamp: new Date().toISOString() }));
app.get('/metrics', metricsHandler);

app.use('/v1', v1Routes);
app.use('/api/v1', v1Routes);
app.use(notFoundHandler);
app.use(errorHandler);

const start = async () => {
    try {
        await db.sequelize.authenticate();
        await db.sequelize.query('CREATE SCHEMA IF NOT EXISTS legal');
        // sync() creates any missing model-defined tables (dev convenience); versioned
        // migrations then apply everything sync cannot (tsvector/GIN/triggers/back-fills)
        // and are the source of truth for production schema changes.
        await db.sequelize.sync({ alter: false });
        await runMigrations(db.sequelize, console.log);
        console.log('[law-service] DB connected, synced and migrated');
    } catch (err) {
        console.error('[law-service] DB connection failed:', err.message);
        process.exit(1);
    }
    realtime.attach(server);
    server.listen(config.port, () => console.log(`[law-service] running on port ${config.port}`));
    startBillingWorker();
    startIngestWorker();
    startNewsletterWorker();

    // Drain this service's payment outbox onto the event bus. Each service owns its own `pcl`
    // schema in its own database, so each needs its own relay — without it, payments record
    // correctly and reach nobody. A no-op unless PAYMENT_SPINE=true, and a relay that fails to
    // start must never block boot: the outbox is durable, so it drains once the cause is fixed.
    const paymentSpine = require('./service/paymentSpine');
    paymentSpine.startPaymentRelay();

    registerShutdown('payment-outbox', async () => { await paymentSpine.stopPaymentRelay(); });
    registerShutdown('billing-worker', async () => { stopBillingWorker(); });
    registerShutdown('ingest-worker', async () => { stopIngestWorker(); });
    registerShutdown('newsletter-worker', async () => { stopNewsletterWorker(); });
    registerShutdown('db', async () => {
        if (db.sequelize && db.sequelize.close) await db.sequelize.close();
    });
    initGracefulShutdown(server);
};

start();
module.exports = app;
